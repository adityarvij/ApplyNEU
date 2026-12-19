import { postWithRateLimit, retryAfterSeconds } from './rateLimit'

export type JobAnalysis =
  | { ok: true; data: { decision?: string; employer_instructions?: unknown; [key: string]: unknown } }
  | { ok: false; status: number; retryAfter?: number }

/** Analyze a NUworks posting, waiting out short model rate limits before retrying. */
export const analyzeJob = async (body: { job_description: string; company: string; title: string }): Promise<JobAnalysis> => {
  const resp = await postWithRateLimit('/me/jobs/analyze', body)
  if (!resp.ok) return { ok: false, status: resp.status, retryAfter: retryAfterSeconds(resp) }
  return { ok: true, data: await resp.json() }
}
