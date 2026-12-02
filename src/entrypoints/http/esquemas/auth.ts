import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email('E-mail inválido')),
  // limite superior evita DoS por senhas gigantes no scrypt
  senha: z.string().min(1, 'Senha obrigatória').max(128),
});

export const registerSchema = z.object({
  nome: z.string().min(1, 'Nome obrigatório').max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email('E-mail inválido')),
  senha: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres').max(128),
  role: z.enum(['paciente', 'profissional']),
  data_nascimento: z.string().optional(),
  telefone: z.string().optional(),
});
