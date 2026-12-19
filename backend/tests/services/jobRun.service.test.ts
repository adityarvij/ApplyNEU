import { jest, describe, it, expect } from '@jest/globals';

const addJob = jest.fn<(...args: any[]) => Promise<any>>();
const sendJobDescription = jest.fn<(...args: any[]) => Promise<any>>();
jest.unstable_mockModule('../../src/services/job.service.ts', () => ({ addJob }));
jest.unstable_mockModule('../../src/services/jobMatch/jobMatch.service.ts', () => ({ sendJobDescription }));
const { analyzeJob } = await import('../../src/services/jobRun/jobRun.service.ts');

describe('analyzeJob', () => {
  it('stores the posting before returning its match and instructions directly', async () => {
    const result = { decision: 'APPLY', match_score: 72, employer_instructions: [] };
    addJob.mockResolvedValue({ job_id: 'job-1' });
    sendJobDescription.mockImplementation(async () => {
      expect(addJob).toHaveBeenCalledWith('Acme', 'Engineer', 'Build things.');
      return result;
    });
    expect(await analyzeJob('user-1', 'Build things.', 'Acme', 'Engineer')).toEqual(result);
    expect(sendJobDescription).toHaveBeenCalledWith('user-1', 'Build things.', 'Acme', 'Engineer');
  });

  it('propagates a model rate limit to the caller', async () => {
    const error = new Error('Rate limited');
    sendJobDescription.mockRejectedValue(error);
    await expect(analyzeJob('user-1', 'Build things.', 'Acme', 'Engineer')).rejects.toBe(error);
  });
});
