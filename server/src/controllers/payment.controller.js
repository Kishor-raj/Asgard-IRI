const crypto = require('crypto');
const Razorpay = require('razorpay');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { logAction } = require('../utils/audit');
const { autoIssueCertificate } = require('./certificate.controller');
const { escapeCsvCell } = require('../utils/sanitize');

let razorpayClient = null;
try {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    razorpayClient = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
} catch (err) {
  console.warn('Razorpay client initialization warning:', err.message);
}

// POST /payments/create-order
exports.createOrder = asyncHandler(async (req, res) => {
  const { amount, currency = 'INR', entityType, entityId } = req.body;
  const userId = req.user.id;

  if (!amount || !entityType || !entityId) {
    return res.status(400).json({
      success: false,
      error: 'amount, entityType, and entityId are required.',
    });
  }

  const allowedEntityTypes = ['conference_registration', 'academy_registration'];
  if (!allowedEntityTypes.includes(entityType)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid entityType for payment.',
    });
  }

  // Verify the target registration exists and belongs to the authenticated user
  const regTable = entityType === 'conference_registration'
    ? 'conference_registrations'
    : 'academy_registrations';
  const { rows: regOwnerRows } = await pool.query(
    `SELECT id FROM ${regTable} WHERE id = $1 AND user_id = $2`,
    [entityId, userId]
  );
  if (regOwnerRows.length === 0) {
    return res.status(403).json({
      success: false,
      error: 'Registration not found or does not belong to your account.',
    });
  }

  const numericAmount = parseFloat(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({
      success: false,
      error: 'Valid positive amount is required.',
    });
  }

  let orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  // Attempt real Razorpay order creation if client exists
  if (razorpayClient && !process.env.RAZORPAY_KEY_ID.includes('mock') && !process.env.RAZORPAY_KEY_ID.includes('sandbox')) {
    try {
      const order = await razorpayClient.orders.create({
        amount: Math.round(numericAmount * 100), // paise
        currency,
        receipt: `rcpt_${entityType}_${entityId}_${Date.now()}`,
      });
      orderId = order.id;
    } catch (razorpayError) {
      console.warn('Razorpay gateway fallback to mock order:', razorpayError.message);
    }
  }

  // Record order in payments table
  const { rows } = await pool.query(
    `INSERT INTO payments
       (user_id, entity_type, entity_id, gateway, order_id, amount, currency, status)
     VALUES ($1, $2, $3, 'razorpay', $4, $5, $6, 'created')
     RETURNING *`,
    [userId, entityType, entityId, orderId, numericAmount, currency]
  );

  res.status(201).json({
    success: true,
    data: {
      orderId,
      amount: numericAmount,
      currency,
      keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_asgard_iri_sandbox_key',
      paymentRecordId: rows[0].id,
    },
  });
});

// POST /payments/verify
exports.verifyPayment = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({
      success: false,
      error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
    });
  }

  if (process.env.NODE_ENV === 'production' && !process.env.RAZORPAY_KEY_SECRET) {
    return res.status(500).json({
      success: false,
      error: 'Payment gateway secret is not configured.',
    });
  }

  // Look up existing order and enforce ownership & pending status before verifying
  const { rows: existingPayments } = await pool.query(
    'SELECT * FROM payments WHERE order_id = $1',
    [razorpay_order_id]
  );
  if (existingPayments.length === 0) {
    return res.status(404).json({
      success: false,
      error: 'Payment order not found.',
    });
  }

  const existingPayment = existingPayments[0];
  if (existingPayment.user_id && existingPayment.user_id !== req.user.id) {
    return res.status(403).json({
      success: false,
      error: 'You are not authorised to verify this payment order.',
    });
  }
  if (existingPayment.status === 'paid') {
    return res.status(409).json({
      success: false,
      error: 'Payment order has already been verified.',
    });
  }

  const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_asgard_iri_secret_key_987654321';
  const body = razorpay_order_id + '|' + razorpay_payment_id;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  const sigBuf = Buffer.from(String(razorpay_signature));
  const expBuf = Buffer.from(expectedSig);
  const sigMatches = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

  // Verify HMAC signature
  if (!sigMatches) {
    // Record failed payment
    await pool.query(
      `UPDATE payments
       SET status = 'failed', payment_id = $1, updated_at = NOW()
       WHERE order_id = $2 AND status = 'created'`,
      [razorpay_payment_id, razorpay_order_id]
    );

    return res.status(400).json({
      success: false,
      error: 'Payment signature verification failed.',
    });
  }

  // Update payments table to 'paid' atomically from 'created'
  const paymentResult = await pool.query(
    `UPDATE payments
     SET status = 'paid', payment_id = $1, updated_at = NOW()
     WHERE order_id = $2 AND status = 'created'
     RETURNING *`,
    [razorpay_payment_id, razorpay_order_id]
  );

  if (paymentResult.rows.length === 0) {
    return res.status(409).json({
      success: false,
      error: 'Payment order could not be finalized.',
    });
  }

  // Always derive target entity strictly from the verified server-side payment record
  const targetEntityType = paymentResult.rows[0].entity_type;
  const targetEntityId = paymentResult.rows[0].entity_id;

  let updatedRegistration = null;
  let issuedCertificate = null;

  // Process entity registration & auto-generate certificate
  if (targetEntityType === 'conference_registration' && targetEntityId) {
    const regRes = await pool.query(
      `UPDATE conference_registrations
       SET payment_status = 'paid', updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [targetEntityId, req.user.id]
    );
    if (regRes.rows.length > 0) {
      updatedRegistration = regRes.rows[0];
      // Fetch conference details for certificate label
      const confRes = await pool.query(
        'SELECT title FROM conferences WHERE id = $1',
        [updatedRegistration.conference_id]
      );
      const confTitle = confRes.rows[0]?.title || 'ASGARD-IRI International Conference';

      try {
        issuedCertificate = await autoIssueCertificate(
          updatedRegistration.user_id,
          'conference',
          updatedRegistration.conference_id,
          `${confTitle} — Delegate Credential`
        );
      } catch (certErr) {
        console.error('Auto certificate generation error (conference):', certErr);
      }
    }
  } else if (targetEntityType === 'academy_registration' && targetEntityId) {
    const regRes = await pool.query(
      `UPDATE academy_registrations
       SET payment_status = 'paid', status = 'confirmed', updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [targetEntityId, req.user.id]
    );
    if (regRes.rows.length > 0) {
      updatedRegistration = regRes.rows[0];
      const progRes = await pool.query(
        'SELECT title FROM academy_programs WHERE id = $1',
        [updatedRegistration.program_id]
      );
      const progTitle = progRes.rows[0]?.title || 'ASGARD Academy Programme';

      try {
        issuedCertificate = await autoIssueCertificate(
          updatedRegistration.user_id,
          'academy',
          updatedRegistration.program_id,
          `${progTitle} — Verified Completion`
        );
      } catch (certErr) {
        console.error('Auto certificate generation error (academy):', certErr);
      }
    }
  }

  res.status(200).json({
    success: true,
    message: 'Payment verified and confirmed successfully.',
    data: {
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      paymentStatus: 'paid',
      registration: updatedRegistration,
      certificate: issuedCertificate,
    },
  });
});

// Admin: GET /admin/payments
exports.adminGetPayments = asyncHandler(async (req, res) => {
  const { status, entityType, search, limit = 50, offset = 0 } = req.query;
  const conditions = [];
  const params = [];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }

  if (entityType && entityType !== 'all') {
    params.push(entityType);
    conditions.push(`p.entity_type = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.order_id ILIKE $${params.length} OR p.payment_id ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const safeOffset = Math.max(0, parseInt(offset, 10) || 0);

  params.push(safeLimit);
  const limitClause = `LIMIT $${params.length}`;
  params.push(safeOffset);
  const offsetClause = `OFFSET $${params.length}`;

  const query = `
    SELECT p.*, u.full_name AS user_name, u.email AS user_email
    FROM payments p
    LEFT JOIN users u ON u.id = p.user_id
    ${whereClause}
    ORDER BY p.created_at DESC
    ${limitClause} ${offsetClause}
  `;

  const { rows } = await pool.query(query, params);

  const countQuery = `
    SELECT COUNT(*) FROM payments p
    LEFT JOIN users u ON u.id = p.user_id
    ${whereClause}
  `;
  const countRes = await pool.query(countQuery, params.slice(0, conditions.length));

  res.status(200).json({
    success: true,
    data: rows,
    total: parseInt(countRes.rows[0].count, 10),
  });
});

// Admin: POST /admin/payments/:id/refund
exports.adminRefundPayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason = 'Administrative refund' } = req.body;

  const { rows } = await pool.query(
    `UPDATE payments
     SET status = 'refunded', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ success: false, error: 'Payment record not found.' });
  }

  const payment = rows[0];

  await logAction({
    userId: req.user.id,
    action: 'REFUND_PAYMENT',
    entityType: 'payment',
    entityId: payment.id,
    req,
  });

  res.status(200).json({
    success: true,
    data: payment,
    message: `Payment marked as refunded: ${reason}`,
  });
});

// Admin: GET /admin/payments/export
exports.exportPaymentsCSV = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, p.order_id, p.payment_id, p.amount, p.currency, p.status, p.entity_type, p.entity_id,
            p.created_at, u.full_name AS user_name, u.email AS user_email
     FROM payments p
     LEFT JOIN users u ON u.id = p.user_id
     ORDER BY p.created_at DESC`
  );

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="asgard_payments_export.csv"');

  const headers = ['ID', 'Order ID', 'Payment ID', 'Amount', 'Currency', 'Status', 'Entity Type', 'Entity ID', 'User Name', 'User Email', 'Created At'];
  res.write(headers.join(',') + '\n');

  for (const row of rows) {
    const csvLine = [
      row.id,
      escapeCsvCell(row.order_id),
      escapeCsvCell(row.payment_id),
      row.amount,
      escapeCsvCell(row.currency),
      escapeCsvCell(row.status),
      escapeCsvCell(row.entity_type),
      row.entity_id,
      escapeCsvCell(row.user_name),
      escapeCsvCell(row.user_email),
      escapeCsvCell(row.created_at ? new Date(row.created_at).toISOString() : ''),
    ].join(',');
    res.write(csvLine + '\n');
  }

  res.end();
});
