# Revisão de interface por agentes

O Danilo pede com frequência que a interface seja avaliada por quem não conhece o produto. Há dois métodos, e os dois valem para o app inteiro ou para uma parte. Ele costuma pedir com frases como "aquele esquema do designer" ou "as personas".

| Método | Responde | Quando usar | Roteiro |
| --- | --- | --- | --- |
| **Designer sênior sem contexto** | A tela está bem feita? Espaço, alinhamento, hierarquia, consistência, acabamento | Depois de mudança visual, para um formato só (celular, tablet ou desktop) ou quando o Danilo aponta acabamento ruim | Este documento |
| **Personas** | Uma pessoa leiga consegue usar? Onde trava, o que entende errado | Fluxo novo, mudança grande de navegação ou texto, antes de abrir para outras pessoas | [teste com personas](teste-com-personas.md), que termina com o designer |

O designer sozinho leva minutos; as personas levam horas e usam bastante do limite da assinatura. Na dúvida, comece pelo designer.

## O que faz o método funcionar

- **Independência.** Quem avalia não recebe `AGENTS.md`, decisões, código, o que mudou nem o que o Danilo achou. Um subagente da ferramenta Agent recebe o `AGENTS.md`: por isso o avaliador roda com `claude -p`, em pasta vazia fora do repositório, sem skills, hooks nem memória. As skills de design entram como texto no prompt.
- **Papéis separados.** O avaliador só avalia. O orquestrador, que conhece o produto, tria, corrige e pede nova avaliação, sem contar o que mudou.
- **Um formato por vez.** A avaliação geral olha pouco para cada largura. Para o celular, peça só celular, com todas as telas em 390 e 320 px.
- **Medir além de olhar.** O avaliador erra medidas. `medidas.jsonl` lista filas de botões que deixam sobra, alvos pequenos e textos cortados.
- **Assinatura, nunca chave de API.** Confira `claude auth status` (`authMethod: claude.ai`).

## Designer sênior no celular

As capturas emulam um telefone com toque (`hasTouch`, `isMobile`): sem isso o app usa os tamanhos de mouse, e botões e alvos parecem menores do que são.

1. **Capturas.** Visita todas as páginas de `pageUrls` com dados sintéticos, rolando, e abre os primeiros formulários e menus de cada uma. Página nova em `/app` entra sozinha.

   ```sh
   export BASE="$HOME/revisao-interface/$(date +%Y%m%d-%H%M)"
   VINTILHA_SCREENS_DIR="$BASE/capturas" npm run capture:screens     # conta como E2E: uma execução por vez na máquina
   node scripts/screen-sheets.mjs "$BASE/capturas" "$BASE/designer/telas"
   ```

2. **Prompt.** Parta do bloco `designer` de [teste com personas](teste-com-personas.md#designer-profissional): mantenha persona, critérios, régua e formato do relatório. Troque ACESSO por uma descrição das pranchas, e COMO AVALIAR por: abrir todas, olhar conjunto e detalhe, comparar telas entre si, listar todos os problemas e pôr em "Não avaliado" o que depende de tocar. Acrescente ao fim o texto da skill `design-critique` (para acessibilidade ou texto, `accessibility-review` e `ux-copy`). Guarde o prompt fora da pasta `designer`.

3. **Rodar isolado**, em segundo plano:

   ```sh
   cd "$BASE/designer" && claude -p --model opus --restricted --strict-mcp-config --mcp-config '{"mcpServers":{}}' \
     --tools Read --allowedTools "Read(./**)" --disable-slash-commands \
     --system-prompt-file "$BASE/prompt.md" --session-id "$(uuidgen)" \
     --output-format stream-json --verbose "Comece agora e, ao terminar, devolva o relatório." > "$BASE/designer.jsonl" < /dev/null
   ```

   A primeira linha da saída deve mostrar só a ferramenta `Read`, `skills` vazio e `apiKeySource: none`. Guarde o `session_id`.

4. **Triar.** Abra a captura de cada achado antes de aceitar. Separe em: corrigir, já decidido (relate a D-xx, não altere), proposta para o Danilo e engano. Corrija a causa no componente comum, não tela por tela.

5. **Reavaliar.** Capture de novo em `$BASE/designer/telas` e retome a mesma sessão com `--resume <session_id>`: "O site foi atualizado. Reavalie do zero, pelos mesmos critérios e com a mesma régua. Para cada achado anterior diga: resolvido, parcial ou persiste. Acrescente o que surgiu." No máximo três rodadas; não discuta nota com ele.

6. **Relatar** ao Danilo: notas da primeira e da última rodada, o que foi corrigido com antes e depois, o que conflita com decisões e o que não foi avaliado.

Para tablet ou desktop, ou para avaliar o uso ao vivo (toque, foco, movimento), use a fase 6 de [teste com personas](teste-com-personas.md), em que o designer navega no site.
