/** Rules for new accounts. The server asks for 8 to 128 characters. */
import { z } from 'zod';

export const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128, 'Use at most 128 characters')
  .regex(/[A-Z]/, 'Add a capital letter')
  .regex(/[0-9]/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a symbol');

const fullName = z.string().trim().min(2, 'Enter your name');

export const registerSchema = z.object({
  organization_name: z.string().trim().min(2, 'Enter your organisation’s name'),
  full_name: fullName,
  email: z.string().trim().email('Enter a valid email address'),
  password: newPassword,
});

export const joinSchema = z.object({ full_name: fullName, password: newPassword });

export type RegisterInput = z.infer<typeof registerSchema>;
export type JoinInput = z.infer<typeof joinSchema>;
