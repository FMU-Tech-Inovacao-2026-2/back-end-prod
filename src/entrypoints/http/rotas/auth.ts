import { Router } from 'express';
import type { AuthService } from '../../../application/auth';
import type { ServicoToken } from '../../../application/portas';
import { loginSchema, registerSchema } from '../esquemas/auth';
import { autenticar } from '../middlewares/autenticacao';
import { limitar } from '../middlewares/limite';

export function rotasAuth(auth: AuthService, tokens: ServicoToken) {
  const router = Router();

  // 10 tentativas a cada 15 minutos por IP + e-mail.
  const limiteLogin = limitar({
    janelaMs: 15 * 60 * 1000,
    maximo: 10,
    chave: (req) => `${req.ip}:${String(req.body?.email ?? '').toLowerCase()}`,
  });

  // Registro (Público)
  router.post('/register', async (req, res) => {
    res.json(await auth.register(registerSchema.parse(req.body)));
  });

  // Login (Público)
  router.post('/login', limiteLogin, async (req, res) => {
    res.json(await auth.login(loginSchema.parse(req.body)));
  });

  router.get('/me', autenticar(tokens), async (req, res) => {
    res.json({ user: await auth.me(req.auth!.sub) });
  });

  return router;
}
