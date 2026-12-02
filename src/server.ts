/**
 * Raiz de composição: o único lugar que conhece todas as camadas.
 * Lê a configuração, cria os adaptadores, injeta nas portas dos casos de uso
 * e entrega ao adaptador de entrada HTTP.
 */
import { env } from './config/env';
import { AuditoriaLog } from './adapters/auditoria/auditoria';
import { ExtratorDemonstracao } from './adapters/ia/demonstracao';
import { GeminiExtractor } from './adapters/ia/gemini';
import { logger } from './adapters/log/logger';
import { PostgresRepository } from './adapters/persistencia/postgres';
import { criarServicoToken } from './adapters/seguranca/jwt';
import { servicoSenhaScrypt } from './adapters/seguranca/senhas';
import { AltaService } from './application/alta';
import { AuthService } from './application/auth';
import { PacienteService } from './application/pacientes';
import type { ExtratorIA } from './application/portas';
import { criarApp } from './entrypoints/http/app';
import { v4 as uuidv4 } from 'uuid';
import { randomBytes } from 'crypto';

function criarIA(): ExtratorIA {
  if (env.GEMINI_PROVEDOR === 'demonstracao') return new ExtratorDemonstracao();
  return new GeminiExtractor({
    provedor: env.GEMINI_PROVEDOR,
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL,
    modelosReserva: env.GEMINI_MODELOS_RESERVA,
    timeoutMs: env.GEMINI_TIMEOUT_MS,
    project: env.GOOGLE_CLOUD_PROJECT,
    location: env.GOOGLE_CLOUD_LOCATION,
  });
}

async function main() {
  if (env.NODE_ENV === 'production' && !env.HEALTHIA_MODO_PILOTO) {
    throw new Error('Nenhum repositório persistente de produção configurado. Para um piloto com dados fictícios, defina HEALTHIA_MODO_PILOTO=true.');
  }

  const auditoria = new AuditoriaLog({ arquivo: env.AUDITORIA_ARQUIVO });
  const tokens = criarServicoToken(env.JWT_SECRET, env.JWT_EXPIRES_IN_SECONDS);
  
  // Setup de persistência PostgreSQL
  const dbUrl = env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/healthia';
  const postgres = new PostgresRepository(dbUrl);

  const app = criarApp({
    auth: new AuthService({ 
      users: postgres, 
      fichas: postgres, 
      senhas: servicoSenhaScrypt, 
      tokens, 
      auditoria,
      gerarId: uuidv4,
      gerarSenhaProvisoria: () => randomBytes(8).toString('hex')
    }),
    alta: new AltaService({ 
      users: postgres, 
      repositorio: postgres, 
      ia: criarIA(), 
      fichas: postgres, 
      auditoria, 
      gerarId: uuidv4 
    }),
    pacientes: new PacienteService({ 
      users: postgres, 
      fichas: postgres, 
      senhas: servicoSenhaScrypt, 
      gerarId: uuidv4, 
      gerarSenhaProvisoria: () => randomBytes(8).toString('hex'), 
      auditoria 
    }),
    tokens,
    corsOrigin: env.CORS_ORIGIN,
    trustProxy: env.TRUST_PROXY,
    info: {
      versao: process.env.K_REVISION ?? process.env.npm_package_version ?? 'dev',
      modoExtracao: env.GEMINI_PROVEDOR,
      piloto: env.HEALTHIA_MODO_PILOTO,
    },
  });

  const servidor = app.listen(env.PORT, () => {
    const modelos = env.GEMINI_PROVEDOR === 'demonstracao' ? '' : `, modelo ${env.GEMINI_MODEL}`;
    logger.info(`API no ar na porta ${env.PORT} (extração: ${env.GEMINI_PROVEDOR}${modelos}${env.HEALTHIA_MODO_PILOTO ? ', modo piloto' : ''})`);
    if (env.AUDITORIA_ARQUIVO) logger.info(`Auditoria também em ${env.AUDITORIA_ARQUIVO}`);
    if (env.NODE_ENV !== 'production') {
      logger.info('Conectado ao PostgreSQL via DATABASE_URL.');
    } else {
      logger.warn('Modo piloto: dados em memória e contas fictícias. Não use dados reais de pacientes.');
    }
  });

  const encerrar = (sinal: string) => {
    logger.info(`Recebido ${sinal}; encerrando conexões.`);
    servidor.close(async () => {
      await auditoria.esvaziar();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', () => encerrar('SIGTERM'));
  process.on('SIGINT', () => encerrar('SIGINT'));
}

main().catch((err) => {
  logger.error({ err }, 'falha ao iniciar');
  process.exit(1);
});
