# Criptografia e gestão de chaves

Atualização em **06/11/2026**: o runtime otimizado aceita o provedor local somente quando a instalação é explicitamente marcada como homologação e usa o banco sintético. Isso permite validar a imagem standalone; não satisfaz o aceite de chaves, backup ou recuperação para dados privados reais.

Atualização em 02/11/2026: o usuário delegou seleção técnica e foi implementado o [formato v1 de registros e adaptadores](fundacao-persistente.md#formato-criptográfico-e-limites), com DEK nova por revisão, Node/OpenSSL, provedor local restrito e cliente Google isolado. A prova local não libera produção, arquivos, IAM/ADC, rotação ou recuperação. A referência física atual está no novo documento; as pendências correspondentes permanecem.

Atualização posterior no mesmo dia: a pedido do usuário ("cada tenant teria apenas uma chave de criptografia para seus valores"), os valores financeiros passaram a usar **uma DEK por tenant, finalidade e versão** (D-30), com cache em memória e sem chamada KMS por registro. O formato v1 com DEK por revisão ficou restrito aos registros de identidade. Detalhes em [implementação atual](#implementação-atual-02112026).

Estado: **modelo aprovado; implementação exercitada em desenvolvimento e homologação sintética, sem validação de produção privada**. Escolhas: criptografia simétrica na aplicação, AES-256-GCM para conteúdo privado, criptografia por envelope e Google Cloud KMS em produção. Complementa [segurança multi-tenant](seguranca-multitenant.md), [metadados consultáveis](metadados-consultaveis.md) e [configuração](configuracao.md).

## Objetivo e fronteira de confiança

Proteger conteúdo privado contra exposição isolada do PostgreSQL, object storage e suas cópias. As chaves capazes de abrir esse conteúdo não ficam em claro no Supabase.

O backend é parte confiável: pode decifrar dados autorizados para sincronização, cálculos, relatórios, PDF e IA. **Este modelo não é criptografia ponta a ponta e não pretende impedir o proprietário da infraestrutura de alterar a aplicação para acessar seu processamento.** Existe um único administrador de plataforma, o proprietário; usuários e tenants continuam sendo fronteiras de autorização independentes.

A garantia se refere aos campos e arquivos protegidos. Os metadados deliberadamente consultáveis continuam visíveis e permitem inferir volumes, relações e atividade. Nem vazamento zero de informação, nem proteção de conteúdo em memória contra controle total do backend são prometidos.

## Implementação atual (02/11/2026)

Desenvolvimento e homologação explícita com dados sintéticos; não libera produção privada.

- **Registro de chaves:** tabela `vintilha.data_keys` (migration `0008`) com `tenant_id`, `id`, `purpose`, `version`, `kek_reference`, `wrapped_key` e `created_at`; `UNIQUE (tenant_id, purpose, version)`, RLS forçada por tenant e apenas `SELECT`/`INSERT` para web/worker. A DEK só é persistida protegida pela KEK (KeyProvider: Google Cloud KMS em produção, arquivo local em desenvolvimento/homologação sintética).
- **Granularidade:** uma DEK por tenant, finalidade e versão. Hoje existe uma finalidade, `values` (valores financeiros, D-36). A versão mais nova é a atual e cifra os valores novos; versões antigas continuam legíveis. A v1 é criada na primeira escrita do tenant, de forma segura contra concorrência.
- **Envelope de valores (formato 2):** `format`, `algorithm` (`A256GCM`), `keyId`, `nonce`, `tag`, `ciphertext`; sem DEK embutida. AAD: tenant, entidade, finalidade da coleção, versão do registro e ID/finalidade/versão da chave. AAD do wrap da DEK: tenant, finalidade, versão e ID da chave.
- **Nonce e limites:** nonce aleatório de 96 bits por cifragem; limite conservador de 2³² cifragens por chave (NIST SP 800-38D), muito acima do uso de um tenant pessoal. Não há contador automático.
- **Cache:** DEKs em claro só na memória do processo, por tenant e ID de chave, por até 5 minutos e no máximo 1.000 entradas; buffers zerados ao sair do cache (melhor esforço). Acerto no cache não chama KMS nem banco; uma falta faz uma consulta à tabela dentro da transação do tenant (RLS) e um `unwrap`. `TenantKeys.clear()` esvazia o cache.
- **Rotação:** `TenantKeys.rotate` cria a versão N+1 e a torna atual, sem recifrar os valores existentes. Não há comando, agenda nem política de rotação periódica.
- **Falha:** sem chave, a operação falha (`Protection unavailable`) e a transação é desfeita; não há fallback em claro nem leitura vazia.
- **Dados antigos:** a `0008` apagou os valores de desenvolvimento cifrados no formato anterior.
- **Código:** interfaces `TenantKeyService` e `DataKeyRegistry` em `src/modules/protection/application/encryption.ts`; serviço `TenantKeys` em `src/adapters/crypto/tenant-keys.ts`; registro PostgreSQL em `src/adapters/postgres/data-keys.ts`; uso em `PostgresStateStore`.

Pendentes: política e comando de rotação periódica, recifragem de valores após comprometimento de uma DEK, rewrap após rotação da KEK, medição real de latência/custo do KMS, ajuste dos parâmetros de cache, arquivos, IAM/ADC, backup e recuperação.

## Interfaces e adaptadores

- EncryptionService controla envelope de conteúdo, autenticidade, contexto e versões; não conhece SDK Google no domínio.
- KeyProvider encapsula proteção/abertura das chaves de dados. Adaptador de produção: Google Cloud KMS, usando biblioteca oficial no servidor.
- Adaptador local: chave de proteção de desenvolvimento em arquivo montado e restrito, configurado por caminho. Somente dados sintéticos; nunca uma chave fixa no repositório.
- Repositórios, ObjectStorage e casos de uso passam por essas fronteiras antes de persistir conteúdo privado. SDK de KMS não é chamado por componentes de UI ou regras financeiras.
- Biblioteca concreta, formato de envelope de arquivo, parâmetros de cache e integrações finais ainda precisam de validação. Não implementar algoritmo criptográfico próprio.

## Hierarquia e granularidade

| Elemento | Função | Localização |
| --- | --- | --- |
| KEK — chave de proteção | Proteger as chaves de dados; não cifrar extratos/PDFs inteiros remotamente. | Google Cloud KMS em produção, separado dos dados Supabase. |
| DEK — chave de dados | Cifrar o conteúdo privado com AES-256-GCM. | Em claro somente na memória autorizada; persistida apenas protegida pela KEK. |
| Registro de chave | Identificar tenant, propósito, versão, KEK de referência e DEK protegida. | PostgreSQL, com metadados mínimos e acesso controlado. |
| Envelope de conteúdo | Identificar formato/algoritmo, versão de chave, nonce, tag e ciphertext. | Registro ou objeto correspondente. |

Granularidade aprovada por D-30 em 01/11/2026: DEKs independentes por tenant, propósito e versão; avaliar DEKs próprias para arquivos e seus limites de tamanho/segmentação. Não reutilizar chaves entre tenants nem a mesma chave para cifra e índices de busca. Quantidade de KEKs e isolamento de projetos/key rings são decisões operacionais a dimensionar; não é necessário criar uma KEK KMS paga por usuário apenas para ter DEKs independentes.

O padrão envelope separa chave de dados e chave de proteção; no Cloud KMS, a KEK permanece no serviço. A granularidade foi aprovada pelo usuário; formato, limites e estratégia de arquivos ainda precisam de desenho e validação. [Google Cloud: envelope encryption](https://docs.cloud.google.com/kms/docs/envelope-encryption)

## Escrita e leitura

### Persistir

1. Autorizar ator e tenant e validar a entidade.
2. Obter ou criar a DEK apropriada ao contexto e à versão.
3. Cifrar o payload privado com nonce único sob essa chave e autenticar seu contexto.
4. Persistir ciphertext, envelope e metadados permitidos; a DEK em claro nunca integra a transação de banco, objeto ou payload de fila.
5. Manter atomicidade da associação entre tenant, chave, entidade e versão. Uploads de objetos precisam de tratamento de falha e limpeza de órfãos.

### Consultar

1. Autorizar a consulta e selecionar candidatos pelo tenant e metadados permitidos.
2. Consultar a DEK protegida e pedir ao KeyProvider sua abertura quando necessário.
3. No adaptador Google, o KMS abre a DEK; a aplicação recebe a DEK e verifica/decifra conteúdo localmente.
4. Aplicar filtros privados, cálculos e apresentação no backend. Enviar somente resultados/contexto autorizado.
5. Não persistir cópias legíveis como cache, temporário ou resumo de desempenho. Resumos financeiros persistidos também são cifrados.

## Integridade e contexto

- AES-GCM exige controle de unicidade do nonce por chave, limites de uso e verificação da tag. CSPRNG, construção e limites serão tratados pela implementação revisada e testada.
- Associar tenant, ID da entidade, propósito e versão do envelope como dados autenticados adicionais (AAD), com serialização estável e versionada.
- Metadados consultáveis que afetem a associação/interpretação devem ter integridade verificada contra o payload/envelope antes de seu uso final; avaliar sua inclusão no AAD. Atualizar campos autenticados exige atualizar a proteção correspondente.
- Contexto do wrap da DEK também vincula tenant, ID da chave, propósito e versão. AAD não é segredo nem autorização; não colocar CPF, valores ou descrições nele.
- AAD precisa ser preservado/reproduzível para a recuperação. Detectar alteração do conteúdo não prova que todos os registros foram devolvidos nem impede sozinho exclusão, replay ou rollback por um administrador do banco.

Cloud KMS exige o mesmo AAD na abertura do conteúdo protegido por esse contexto. [Referência](https://docs.cloud.google.com/kms/docs/additional-authenticated-data)

## Identidade de produção e permissões

- Configurar o recurso CryptoKey por nome completo em variável de ambiente; nenhuma KEK de produção é colocada no `.env`, no Supabase ou na imagem Docker.
- Autenticar o adaptador por Application Default Credentials. Em ambiente Google Cloud, preferir identidade de serviço vinculada; fora dele, avaliar Workload Identity Federation. Não depender de chave JSON de longa duração como padrão.
- `GOOGLE_APPLICATION_CREDENTIALS`, quando necessário, aponta a configuração/arquivo montado apropriado; não contém o JSON dentro do `.env`.
- Conceder às identidades de execução apenas uso criptográfico nas chaves necessárias, não criação, alteração de IAM ou destruição de chaves. Migração de banco não precisa de poder administrativo no KMS por padrão.
- Administração e execução usam identidades distintas mesmo com um só operador humano. Não exigir um segundo administrador nem criar um fluxo de aprovação por duas pessoas como premissa.
- A conta admin do aplicativo e as credenciais operacionais PostgreSQL não concedem acesso KMS automaticamente. Separação dos processos, funções de manutenção e procedimentos de recuperação estão em [administração e manutenção](administracao-e-manutencao.md).
- Separar desenvolvimento/teste e produção. Escolher localização da KEK conforme região da aplicação, restrições e disponibilidade ainda a definir.

Esses controles usam IAM e ADC do Google Cloud. Não tornam a autorização do tenant automática: uma identidade com poder de abrir todas as DEKs continua tendo esse alcance se comprometida. [IAM](https://docs.cloud.google.com/kms/docs/iam), [ADC](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc)

## Cache, custo e indisponibilidade

- Chamadas KMS protegem/abrem DEKs; não se envia cada lançamento ou PDF ao KMS.
- Permitir cache de DEK somente em memória, segregado por tenant/propósito/versão, com prazo e limite de tamanho. Valores iniciais implementados: 5 minutos e 1.000 entradas por processo; ajustar após medir latência e risco.
- Evitar persistência em Redis, disco, logs, dump de diagnóstico e caches de framework. Não prometer apagamento físico perfeito da memória de um runtime com garbage collector.
- Revogar o acesso KMS bloqueia novas aberturas; não apaga chaves já carregadas. A resposta a incidente inclui esvaziar caches/reiniciar processos e avaliar exposição.
- Sem chave válida, uma operação que precise decifrar/cifrar falha explicitamente. Uma chave ainda em cache pode permitir operação conforme sua política; após expirar, não há fallback para texto claro ou chave padrão.
- Mostrar indisponibilidade sem tratar falha de decifragem como conta vazia, saldo zero ou autorização bancária revogada.

## Rotação, backup e recuperação

- Versionar envelopes e DEKs; registrar a referência necessária para abrir material antigo.
- Rotação da KEK no KMS não recifra automaticamente os dados existentes. Planejar rewrap das DEKs e manutenção das versões antigas enquanto houver dependências, inclusive backups.
- Rewrap troca a proteção da DEK; não corrige comprometimento da própria DEK. Nesse caso, criar DEK nova e planejar recifragem do conteúdo afetado e tratamento das cópias.
- Testar restauração com banco, objetos, DEKs protegidas, referências/AAD e permissões KMS. Não copiar a KEK para o backup Supabase como atalho.
- Destruição de uma versão pode tornar dados irrecuperáveis. Documentar inventário de dependências, retenção e procedimento de exclusão antes de habilitar qualquer descarte automático.
- Períodos de rotação, retenção e política de recuperação de desastre permanecem pendentes; não prometer recuperação apenas por existir dump do banco.

O Google distingue rotação de recriptografia dos dados e preserva a necessidade de gerir versões antigas. [Rotação](https://docs.cloud.google.com/kms/docs/key-rotation), [recifragem](https://docs.cloud.google.com/kms/docs/re-encrypt-data)

## Defesa complementar e observabilidade

- Manter autorização por tenant, consultas parametrizadas, roles mínimas e RLS complementar aprovado, sem apresentar isso como contenção absoluta de um backend comprometido.
- Registrar ator/serviço, ação, referência opaca, resultado e correlação; excluir conteúdo financeiro, DEKs, credenciais e corpos de resposta de logs.
- Auditar operações de chave e ações da aplicação. Chamadas KMS não equivalem à auditoria de cada registro lido quando há cache de DEK. Confirmar a configuração efetiva dos logs de acesso do serviço na implantação.
- Definir alertas para falhas, uso de chaves fora do padrão e exportações excessivas, sem logar os dados exportados. Regras e limiares serão ajustados ao uso real.
- Proteger deploy, host, dependências, sessões administrativas, comunicação TLS e acesso ao storage. Esses controles reduzem risco e alcance; não alteram a fronteira de confiança do backend.

## Pendências antes da implementação com dados reais

Formato criptográfico de arquivos; política de rotação periódica e recifragem (a granularidade tenant/finalidade/versão, o formato 2 de valores e o limite de nonce estão implementados em desenvolvimento); ajuste dos parâmetros de cache; recursos Google/IAM/ADC; custos; retenção; recuperação e migração do esquema.

Nenhum recurso Google foi criado e nenhuma credencial obtida. As implementações citadas acima estão no código e restritas a desenvolvimento.
