// Quality tiers and SIMULATED SMS / mesh fallback, computed on the receiver (no Socket.IO server).
import { buildQualityEvent, createEngineState, decide, signalHealthScore } from '@zerosignal/shared';

export function createReceiverSim(me, dispatch) {
  let engine = createEngineState();
  let view = null;
  const held = [];

  const deliver = (payload) => {
    const alert = payload?.alert;
    if (view?.tier !== 'CACHED' || !alert) return dispatch('alert:received', payload);
    if (alert.priority !== 'CRITICAL') return held.push(payload);
    dispatch('mesh:relay', { from: 'nearby-device (simulated)', to: me.receiverId, messageId: alert.id });
    return dispatch('sms:simulated', { alert, bytes: new TextEncoder().encode(alert.translations?.en?.summary ?? '').length });
  };

  const update = ({ metrics, simulated }) => {
    const { decision, state } = decide(metrics, 'NORMAL', engine);
    engine = state;
    view = { id: me.receiverId, broadcastId: me.broadcastId, name: me.name, language: me.language, tier: decision.tier, mode: decision.mode, reason: decision.reason, health: signalHealthScore(metrics), metrics, simulated };
    dispatch('receiver:state', view);
    const event = buildQualityEvent(decision, { at: new Date(), receiverId: me.receiverId, broadcastId: me.broadcastId });
    if (event) dispatch('quality:changed', event);
    if (decision.tier !== 'CACHED') held.splice(0).forEach((p) => dispatch('alert:received', p));
    return decision;
  };

  return { deliver, update, state: () => (view ? { tier: view.tier, mode: view.mode, reason: view.reason, health: view.health, metrics: view.metrics, simulated: view.simulated } : undefined) };
}
