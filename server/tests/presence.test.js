import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { signToken } from '../src/middleware/auth.js';
import { Broadcast, EmergencyMessage } from '../src/models/index.js';
import { getDefaultRealtimeBus, publishRealtimeEvent } from '../src/services/realtimeBus.js';

let mongod;
let app;
let broadcastId;
let messageId;
let receiverToken;
let broadcasterToken;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const b = await Broadcast.create({
    title: 'Cyclone Alpha',
    status: 'LIVE',
    createdBy: new mongoose.Types.ObjectId(),
    startedAt: new Date(),
  });
  broadcastId = String(b._id);
  const m = await EmergencyMessage.create({
    broadcastId: b._id,
    createdBy: b.createdBy,
    original: 'Evacuate zone 4 immediately',
    summary: 'Evacuate zone 4',
    recommendedAction: 'Move inland',
    priority: 'CRITICAL',
    category: 'CYCLONE',
    sentAt: new Date(),
    expiresAt: new Date(Date.now() + 3600_000),
  });
  messageId = String(m._id);

  receiverToken = signToken({
    _id: new mongoose.Types.ObjectId(),
    role: 'receiver',
    name: 'Rina',
    email: 'rina@example.test',
  });
  broadcasterToken = signToken({
    _id: b.createdBy,
    role: 'broadcaster',
    name: 'Ops Lead',
    email: 'ops@example.test',
  });

  app = createApp({
    ai: { enabled: false },
    signer: { algorithm: 'Ed25519', publicKeyB64: '', verify: () => false },
    realtime: { stats: () => ({ sockets: 0, connectedReceivers: 0, pendingDeliveries: 0 }), getReceivers: () => [] },
    cloudinary: { configured: false },
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

describe('Serverless presence, control, ack, ops, and broadcastId event filtering', () => {
  it('requires auth for presence routes and enforces RBAC on control/ops', async () => {
    const unauth = await request(app).post('/api/realtime/presence').send({});
    expect(unauth.status).toBe(401);

    const badControl = await request(app)
      .post('/api/realtime/control')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', command: { preset: '2G' } });
    expect(badControl.status).toBe(403);

    const badOps = await request(app)
      .get(`/api/realtime/ops/${broadcastId}`)
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(badOps.status).toBe(403);
  });

  it('tracks receiver presence, delivers queued control command, and aggregates delivery ticks', async () => {
    const p1 = await request(app)
      .post('/api/realtime/presence')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', name: 'Rina', language: 'en', state: { tier: '480p' } });
    expect(p1.status).toBe(200);
    expect(p1.body.command).toBeNull();

    const ctrl = await request(app)
      .post('/api/realtime/control')
      .set('Authorization', `Bearer ${broadcasterToken}`)
      .send({ broadcastId, receiverId: 'r1', command: { preset: '2G' } });
    expect(ctrl.status).toBe(200);

    // Next heartbeat retrieves and clears the command.
    const p2 = await request(app)
      .post('/api/realtime/presence')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', name: 'Rina', language: 'en', state: { tier: 'TEXT' } });
    expect(p2.body.command).toEqual({ preset: '2G' });

    const p3 = await request(app)
      .post('/api/realtime/presence')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', name: 'Rina', language: 'en', state: { tier: 'TEXT' } });
    expect(p3.body.command).toBeNull();

    // RECEIVED -> DELIVERED tick, SAFE -> ACKED tick.
    const ack1 = await request(app)
      .post('/api/realtime/ack')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', messageId, status: 'RECEIVED' });
    expect(ack1.status).toBe(200);

    const ops1 = await request(app)
      .get(`/api/realtime/ops/${broadcastId}`)
      .set('Authorization', `Bearer ${broadcasterToken}`);
    expect(ops1.status).toBe(200);
    expect(ops1.body.receivers).toHaveLength(1);
    expect(ops1.body.deliveries[messageId].r1.status).toBe('DELIVERED');
    expect(ops1.body.messages).toHaveLength(1);

    const ack2 = await request(app)
      .post('/api/realtime/ack')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ broadcastId, receiverId: 'r1', messageId, status: 'SAFE' });
    expect(ack2.status).toBe(200);

    const ops2 = await request(app)
      .get(`/api/realtime/ops/${broadcastId}`)
      .set('Authorization', `Bearer ${broadcasterToken}`);
    expect(ops2.body.deliveries[messageId].r1.status).toBe('ACKED');
    expect(ops2.body.acks.length).toBeGreaterThanOrEqual(2);
  });

  it('filters /api/realtime/events by broadcastId server-side', async () => {
    getDefaultRealtimeBus().clearMemoryForTests();
    await publishRealtimeEvent('alert:received', { alert: { id: 'a1', broadcastId: 'b-one' } });
    await publishRealtimeEvent('alert:received', { alert: { id: 'a2', broadcastId: 'b-two' } });

    const res = await request(app).get('/api/realtime/events?mode=poll&broadcastId=b-one');
    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].payload.alert.id).toBe('a1');
  });
});
