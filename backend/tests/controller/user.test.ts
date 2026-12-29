import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import { AppError } from '../../src/errors/AppError.ts';

const getUser = jest.fn<(user_id: string) => Promise<any>>();
const updateUser = jest.fn<(user_id: string, first_name?: string, last_name?: string, grad_year?: number) => Promise<any>>();
const getUserApplicationStats = jest.fn<(user_id: string) => Promise<any>>();

const authenticate = jest.fn((req: any, _res: any, next: any) => {
  req.auth = { userId: USER_ID };
  next();
});

jest.unstable_mockModule('../../src/services/user/user.service.ts', () => ({
  getUser,
  updateUser,
}));

jest.unstable_mockModule('../../src/services/application.service.ts', () => ({
  addJobApplication: jest.fn(),
  getUserApplicationStats,
  getUserApplications: jest.fn(),
  updateApplicationStatus: jest.fn(),
}));

jest.unstable_mockModule('../../src/controller/middleware/authenticate.ts', () => ({
  authenticate: (req: any, res: any, next: any) => authenticate(req, res, next),
}));

const { app } = await import('../../src/app.ts');

const USER_ID = 'test-user-id';

const validUserBody = {
  user_id: USER_ID,
  first_name: 'Ada',
  last_name: 'Lovelace',
  grad_year: 2026,
};

const rejectAuth = () =>
  authenticate.mockImplementation((_req: any, res: any) =>
    res.status(401).json({ message: 'Unauthorized.' })
  );

beforeEach(() => {
  getUser.mockReset();
  updateUser.mockReset();
  getUserApplicationStats.mockReset();
  authenticate.mockReset();
  authenticate.mockImplementation((req: any, _res: any, next: any) => {
    req.auth = { userId: USER_ID };
    next();
  });
});

describe('removed signup endpoint', () => {
  it('returns 404 because Supabase provisions users through its trigger', async () => {
    const res = await request(app).post('/users/new').send(validUserBody);
    expect(res.status).toBe(404);
  });
});

describe('GET /me', () => {
  it('returns 200 and the user record when found', async () => {
    const user = { ...validUserBody };
    getUser.mockResolvedValue(user);

    const res = await request(app).get('/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(user);
    expect(getUser).toHaveBeenCalledWith(USER_ID);
  });

  it('returns 404 when the user does not exist', async () => {
    getUser.mockRejectedValue(new AppError(404, 'User not found.'));

    const res = await request(app).get('/me');

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('User not found.');
  });

  it('returns 401 when the token is rejected', async () => {
    rejectAuth();

    const res = await request(app).get('/me');

    expect(res.status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();
  });

  it('returns 500 when the service throws a non-AppError', async () => {
    getUser.mockRejectedValue(new Error('db down'));

    const res = await request(app).get('/me');

    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Internal server error.');
  });
});

describe('PUT /me', () => {
  const updateBody = {
    first_name: 'Grace',
    last_name: 'Hopper',
    grad_year: 2027,
  };

  it('returns 200 and the updated user on valid input', async () => {
    const updated = { user_id: USER_ID, ...updateBody };
    updateUser.mockResolvedValue(updated);

    const res = await request(app).put('/me').send(updateBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(updated);
    expect(updateUser).toHaveBeenCalledWith(USER_ID, 'Grace', 'Hopper', 2027);
  });

  it.each([
    ['first_name', { first_name: 'Grace' }, ['Grace', undefined, undefined]],
    ['last_name', { last_name: 'Hopper' }, [undefined, 'Hopper', undefined]],
    ['grad_year', { grad_year: 2027 }, [undefined, undefined, 2027]],
  ])('forwards only %s when it is the only field sent', async (_field, body, args) => {
    updateUser.mockResolvedValue({ user_id: USER_ID, ...updateBody });

    const res = await request(app).put('/me').send(body);

    expect(res.status).toBe(200);
    expect(updateUser).toHaveBeenCalledWith(USER_ID, ...args);
  });

  it('returns 400 when no updatable field is sent', async () => {
    const res = await request(app).put('/me').send({ email: 'ada@example.com' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Provide at least one of first_name, last_name or grad_year.');
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each(['first_name', 'last_name'])(
    'returns 400 when %s is empty',
    async (field) => {
      const res = await request(app).put('/me').send({ ...updateBody, [field]: '  ' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(`${field} cannot be empty.`);
      expect(updateUser).not.toHaveBeenCalled();
    }
  );

  it.each([0, 1999, 2041, 'soon'])(
    'returns 400 when grad_year is %s',
    async (grad_year) => {
      const res = await request(app).put('/me').send({ ...updateBody, grad_year });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('grad_year must be between 2000 and 2040.');
      expect(updateUser).not.toHaveBeenCalled();
    }
  );

  it('returns 401 when the token is rejected', async () => {
    rejectAuth();

    const res = await request(app).put('/me').send(updateBody);

    expect(res.status).toBe(401);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('authenticates before validating the body (invalid body + rejected token -> 401)', async () => {
    rejectAuth();

    const res = await request(app).put('/me').send({});

    expect(res.status).toBe(401);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('propagates a 404 AppError when the user disappears between checks', async () => {
    updateUser.mockRejectedValue(new AppError(404, 'User not found.'));

    const res = await request(app).put('/me').send(updateBody);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('User not found.');
  });

  it('returns 500 when the service throws a non-AppError', async () => {
    updateUser.mockRejectedValue(new Error('db down'));

    const res = await request(app).put('/me').send(updateBody);

    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Internal server error.');
  });
});

describe('GET /me/application-stats', () => {
  it('returns 200 and the aggregate application stats', async () => {
    const stats = { pending: 1, applied: 2, interview: 0, offer: 0, rejected: 1 };
    getUserApplicationStats.mockResolvedValue(stats);

    const res = await request(app).get('/me/application-stats');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(stats);
    expect(getUserApplicationStats).toHaveBeenCalledWith(USER_ID);
  });

  it('returns 401 when the token is rejected', async () => {
    rejectAuth();

    const res = await request(app).get('/me/application-stats');

    expect(res.status).toBe(401);
    expect(getUserApplicationStats).not.toHaveBeenCalled();
  });

  it('returns 500 when the service throws a non-AppError', async () => {
    getUserApplicationStats.mockRejectedValue(new Error('db down'));

    const res = await request(app).get('/me/application-stats');

    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Internal server error.');
  });
});

export { USER_ID };
