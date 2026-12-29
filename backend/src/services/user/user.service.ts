import { pool } from '../../db/index.ts';
import { AppError } from '../../errors/AppError.ts';

/**
 * Fetches a user record joined with their profile row.
 * Email lives only in Supabase Auth's auth.users now, not here -- the frontend already
 * reads it from the auth session it holds client-side.
 * @param user_id - ID of the user to retrieve
 */
export const getUser = async (user_id: string) => {
    try {
        const result = await pool.query(
            `
            SELECT u.user_id, p.first_name, p.last_name, p.grad_year
            FROM users u JOIN profile p ON p.user_id = u.user_id
            WHERE u.user_id = $1;
            `,
            [user_id]
        );
        if (result.rows.length === 0) throw new AppError(404, 'User not found.');
        return result.rows[0];
    } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError(500, 'Error getting user.');
    }
};

/**
 * Updates whichever profile fields are provided; omitted fields keep their stored value.
 * @param user_id - ID of the user to update
 * @param first_name - Updated first name
 * @param last_name - Updated last name
 * @param grad_year - Updated graduation year
 */
export const updateUser = async (user_id: string, first_name?: string, last_name?: string, grad_year?: number) => {
    try {
        const result = await pool.query(
            `
            UPDATE profile
            SET first_name = COALESCE($1, first_name),
                last_name  = COALESCE($2, last_name),
                grad_year  = COALESCE($3, grad_year)
            WHERE user_id = $4
            RETURNING user_id, first_name, last_name, grad_year;
            `,
            [first_name, last_name, grad_year, user_id]
        );
        if (result.rows.length === 0) throw new AppError(404, 'User not found.');
        return result.rows[0];
    } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError(500, 'Error updating user.');
    }
};
