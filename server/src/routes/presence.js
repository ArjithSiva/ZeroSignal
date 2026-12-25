// Receiver presence and acknowledgements for serverless hosting (no Socket.IO).
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Acknowledgment, EmergencyMessage } from '../models/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { objectId, validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { sanitizeText } from '../utils/sanitize.js';

const schema = new mongoose.Schema({
  key: { type: String, unique: true }, broadcastId: { type: String, index: true }, receiverId: String,
  name: String, language: String, location: { lat: Number, lng: Number }, seenAt: { type: Date, expires: 60 },
  state: mongoose.Schema.Types.Mixed, command: mongoose.Schema.Types.Mixed,
});
const Presence = mongoose.models.Presence ?? mongoose.model('Presence', schema);
const receiverId = z.string().trim().min(1).max(60);
const location = z.object({ lat: z.number(), lng: z.number() }).optional();

export function presenceRoutes() {
  const r = Router();
  r.use(authenticate);
  const keyOf = (req) => `${req.body.broadcastId}:${req.user.id}:${req.body.receiverId}`;

  r.post('/presence', validate({ body: z.object({ broadcastId: objectId, receiverId, name: z.string().max(80), language: z.string().max(8), location, state: z.record(z.unknown()).optional() }) }), asyncHandler(async (req, res) => {
    const { broadcastId, name, language } = req.body;
    const before = await Presence.findOneAndUpdate({ key: keyOf(req) }, { $set: { broadcastId, receiverId: req.body.receiverId, name: sanitizeText(name, 80), language, location: req.body.location, state: req.body.state, seenAt: new Date() }, $unset: { command: 1 } }, { upsert: true }).lean();
    res.json({ ok: true, command: before?.command ?? null });
  }));

  const command = z.object({ preset: z.string().max(20).optional(), slider: z.number().optional(), scenario: z.enum(['degrading', 'chaos', 'stop']).optional() });
  r.post('/control', requireRole('broadcaster', 'admin'), validate({ body: z.object({ broadcastId: objectId, receiverId, command }) }), asyncHandler(async (req, res) => {
    await Presence.updateMany({ broadcastId: req.body.broadcastId, receiverId: req.body.receiverId }, { command: req.body.command });
    res.json({ ok: true });
  }));

  r.post('/ack', validate({ body: z.object({ broadcastId: objectId, receiverId, messageId: objectId, status: z.enum(['RECEIVED', 'SAFE', 'NEED_HELP']), location }) }), asyncHandler(async (req, res) => {
    const { broadcastId, messageId, status } = req.body;
    await Acknowledgment.updateOne({ messageId, receiverId: req.body.receiverId, status }, { $setOnInsert: { broadcastId, userId: req.user.id, location: req.body.location, at: new Date() } }, { upsert: true });
    res.json({ ok: true });
  }));

  r.get('/ops/:id', requireRole('broadcaster', 'admin'), validate({ params: z.object({ id: objectId }) }), asyncHandler(async (req, res) => {
    const [rows, acks, sent] = await Promise.all([
      Presence.find({ broadcastId: req.params.id, seenAt: { $gt: new Date(Date.now() - 30_000) } }).lean(),
      Acknowledgment.find({ broadcastId: req.params.id }).sort({ at: -1 }).limit(100).lean(),
      EmergencyMessage.find({ broadcastId: req.params.id }).sort({ sentAt: -1 }).limit(20).lean(),
    ]);
    const deliveries = {};
    for (const a of [...acks].reverse()) {
      const id = String(a.messageId);
      const answered = a.status !== 'RECEIVED' || deliveries[id]?.[a.receiverId]?.status === 'ACKED';
      (deliveries[id] ??= {})[a.receiverId] = { messageId: id, receiverId: a.receiverId, status: answered ? 'ACKED' : 'DELIVERED' };
    }
    const names = Object.fromEntries(rows.map((p) => [p.receiverId, p.name]));
    res.json({
      deliveries,
      messages: sent.map((m) => ({ id: String(m._id), broadcastId: String(m.broadcastId), priority: m.priority, category: m.category, summary: m.summary, sentAt: m.sentAt, expiresAt: m.expiresAt, zone: m.zone?.lat != null ? m.zone : null, supersededBy: m.supersededBy ? String(m.supersededBy) : undefined })),
      receivers: rows.map((p) => ({ ...p.state, id: p.receiverId, broadcastId: p.broadcastId, name: p.name, language: p.language, location: p.location?.lat != null ? p.location : null, connection: 'CONNECTED' })),
      acks: acks.map((a) => ({ messageId: String(a.messageId), receiverId: a.receiverId, name: names[a.receiverId] ?? a.receiverId, status: a.status, location: a.location?.lat != null ? a.location : null, at: a.at.getTime() })),
    });
  }));
  return r;
}
