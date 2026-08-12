import { NextResponse } from 'next/server';

import { isValidWorkerAuthorization } from '@/lib/automation/endpoint-auth';
import { createScheduledWorkerClient, runCommercialWorkerCycle } from '@/lib/automation/scheduler';
import { getWorkerEnv } from '@/lib/env';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const started = Date.now();
  const env = getWorkerEnv();
  if (!isValidWorkerAuthorization(request.headers.get('authorization'), env.WORKER_INTERNAL_SECRET))
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const invoker = request.headers.get('x-worker-invoker')?.slice(0, 80) || 'http-scheduler';
  try {
    const { supabase, actorId } = await createScheduledWorkerClient();
    const result = await runCommercialWorkerCycle(supabase, actorId, invoker);
    console.info('commercial_worker_cycle', {
      workerId: result.workerId,
      invoker,
      organizations: result.organizations,
      processed: result.processed,
      failed: result.failed,
      durationMs: Date.now() - started,
    });
    return NextResponse.json(result);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'Falha interna.';
    console.error('commercial_worker_cycle_failed', {
      invoker,
      message,
      durationMs: Date.now() - started,
    });
    const busy = message.includes('Ciclo recusado');
    return NextResponse.json({ error: message }, { status: busy ? 429 : 500 });
  }
}

export async function GET(request: Request) {
  return POST(request);
}
