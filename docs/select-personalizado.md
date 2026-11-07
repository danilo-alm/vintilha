# Select personalizado

O componente reutilizável `src/components/ui/select.tsx` usa Radix Select e os tokens do Vintilha. É usado nos formulários e filtros atuais para manter aparência, teclado, foco e validação consistentes.

## Uso

`Select` recebe `id`, `options` (`value`, `label`, `disabled` opcional), `value`/`onValueChange` ou `defaultValue`, `name`, `disabled`, `form`, `ref` e atributos ARIA. `LabeledSelect` associa o rótulo ao campo. Opção vazia pode representar "Todos", "Sem categoria" ou "Sem instituição".

```tsx
<Select
  id="filter-account"
  name="accountId"
  defaultValue=""
  options={[
    { value: "", label: "Todas as contas" },
    { value: "account-id", label: "Conta" },
  ]}
/>
```

O `ref` aponta para o campo visível, para que formulários possam focar erros. Use estado controlado ou uma `key` se o valor inicial mudar após navegação. O código auxiliar interno do Radix não é enviado; o formulário preserva o valor original.

## Interação e acessibilidade

- Espaço/setas abrem e navegam; Home/End vão aos extremos; digitação busca; Enter seleciona; Escape cancela.
- O foco retorna ao campo ao fechar; opção focada e selecionada são visíveis em temas claro/escuro.
- O menu limita altura/posição ao viewport e usa alvos de toque adequados para telas estreitas.
- Dentro de `FormDialog`, o portal respeita a camada modal e não libera interação com o fundo.
- Rótulos e mensagens são fornecidos pelo fluxo, com catálogos pt-BR/en.

Não substitua o controle visível por manipulação de um input nativo oculto. Mudanças devem ter testes de componente e de formulário conforme a [estratégia de testes](estrategia-de-testes.md).
