import { addJob } from '../job.service.ts';
import { sendJobDescription } from '../jobMatch/jobMatch.service.ts';

/** Store and score a NUworks posting without a background agent run. */
export const analyzeJob = async (user_id: string, job_description: string, company: string, title: string) => {
  await addJob(company, title, job_description);
  return sendJobDescription(user_id, job_description, company, title);
};
