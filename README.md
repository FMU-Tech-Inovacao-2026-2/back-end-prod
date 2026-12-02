# Back-end — HealthIA

API do módulo Alta Assistida, em Node.js, Express, TypeScript e Zod.

## Executar localmente

Requer Node.js 20.19 ou superior e uma instância PostgreSQL ativa.

```bash
npm install
cp .env.example .env
```

Edite `.env` e configure as seguintes variáveis essenciais:

| Variável | Descrição | Exemplo |
| --- | --- | --- |
| `DATABASE_URL` | String de conexão PostgreSQL | `postgresql://user:pass@localhost:5432/healthia` |
| `JWT_SECRET` | Chave para assinaturas de token (min 32 chars) | `super-secret-key-123...` |
| `GEMINI_PROVEDOR` | Modo de extração (`demonstracao`, `api-key`, `vertex`) | `api-key` |
| `GEMINI_API_KEY` | Chave da API do Google AI Studio (se `api-key`) | `AIza...` |

### Modos de Extração

| Valor | Como extrai | Requisito |
| --- | --- | --- |
| `demonstracao` | Respostas preparadas para os sumários do catálogo, sem IA | Nenhum |
| `api-key` | Gemini API | `GEMINI_API_KEY` |
| `vertex` | Gemini no Vertex AI (Google Cloud) | `GOOGLE_CLOUD_PROJECT` e credenciais ADC |

O modelo padrão é `gemini-1.5-flash` (`GEMINI_MODEL`). Se estiver indisponível, a API tenta os modelos de `GEMINI_MODELOS_RESERVA`.

```bash
npm run dev
```

API: `http://localhost:3000`. Verificação: `GET /health`.

## Arquitetura

O código segue arquitetura hexagonal:

```
src/
  domain/       regras puras: verificação de origem, aceite, decisões (G2), hash
  application/  casos de uso (auth, pacientes, alta) e portas (interfaces)
  adapters/     PostgreSQL, Gemini, demonstração, scrypt, JWT, auditoria JSONL, logger
  entrypoints/  HTTP (Express): rotas, esquemas Zod, autenticação, erros
  server.ts     raiz de composição
```

## Testar no Postman

Importe `docs/postman/HealthIA.postman_collection.json`. 

**Fluxo de exemplo:**
1. **Registro/Login profissional** (`POST /auth/register` ou `/auth/login`).
2. **Criar extração** (`POST /alta/extracoes`).
3. **Aprovar extração** (`POST /alta/extracoes/:id/aprovar`).
4. **Login paciente** (`POST /auth/register` ou `/auth/login`).
5. **Ver meu plano** (`GET /alta/planos/me`).

## Endpoints Principais

### Autenticação e Registro
- `POST /auth/register`: Cria novo usuário e perfil. Pode criar paciente com `role: "paciente"`.
- `POST /auth/login`: Autenticação e emissão de JWT.
- `GET /auth/me`: Retorna o usuário autenticado.

### Fichário de Pacientes
- `GET /pacientes`: Lista pacientes.
- `POST /pacientes`: Cadastra paciente e cria conta de acesso.
- `GET /pacientes/:id`: Detalhes do paciente e sumários.
- `POST /pacientes/:id/sumarios`: Adiciona sumário clínico à ficha.

### Alta Assistida
- `GET /alta/termo-aceite`: Consulta o termo de aceite vigente.
- `POST /alta/extracoes`: Gera sugestões via IA.
- `POST /alta/extracoes/:id/aprovar`: Valida o aceite humano e gera o plano de alta.
- `GET /alta/planos/me`: Consulta o plano de alta aprovado (paciente).

## Persistência e Compliance (LGPD)

- **Banco de Dados**: PostgreSQL.
- **Segurança**: RLS (Row Level Security) habilitado no banco para garantir isolamento de dados entre pacientes e profissionais.
- **Audit**: Todas as ações críticas são registradas em `audit_logs`.
- **Integridade**: O plano de alta possui um `hash_conteudo` (SHA-256) que vincula o aceite ao conteúdo exato das sugestões aprovadas.
- **Compliance**: O fluxo exige aceite explícito de termos de responsabilidade e uso de dados para fins de tutela da saúde.

## Docker

```bash
docker compose up api-dev     # desenvolvimento com recarga, porta 3000
docker compose up api-prod    # imagem de produção, porta 3001
```

## CI

`.github/workflows/ci.yml` roda `typecheck`, `test`, `build` e auditoria de dependências.
