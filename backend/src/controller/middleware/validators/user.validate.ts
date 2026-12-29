import { body, validationResult } from 'express-validator';
import type { Request, Response, NextFunction } from 'express';

const handleValidation = (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ message: errors.array()[0]?.msg ?? 'Validation error.' });
        return;
    }
    next();
};

export const validateUpdateUser = [
    body().custom((value) =>
        ['first_name', 'last_name', 'grad_year'].some((field) => value?.[field] !== undefined)
    ).withMessage('Provide at least one of first_name, last_name or grad_year.'),
    body('first_name').optional().trim().notEmpty().withMessage('first_name cannot be empty.'),
    body('last_name').optional().trim().notEmpty().withMessage('last_name cannot be empty.'),
    body('grad_year').optional().isInt({ min: 2000, max: 2040 }).withMessage('grad_year must be between 2000 and 2040.'),
    handleValidation,
];

