# Accio — AccioIcon/Navbar: etapa final (MusicPlayerWidget 360px + commit + deploy + verificação em produção)

A etapa do sistema `AccioIcon` (18 variantes) e da reorganização da barra superior foi aprovada com base no QA visual (1360/1024/768/360) e no build/testes verdes. Execute agora a etapa final, nesta ordem, sem reabrir decisões já fechadas:

### 1. Corrigir o MusicPlayerWidget em 360px (único ajuste visual pendente)

- Em `360x740`, no topo da página, o widget flutuante de música encosta na borda esquerda do card "Livro da Admissão · 1º Lote".
- Corrija só o posicionamento/contenção do widget em telas estreitas (ex.: respeitar safe-area/padding lateral, não sobrepor o card no topo, manter acesso ao play/pause), sem mudar comportamento de áudio, playlist ou estado.
- Revalide com screenshot em `360x740` (topo e após scroll) e confirme que 768/1024/1360 não regrediram.

### 2. Revisão final antes do commit

- `git status`/`git diff --stat`: confirme que só arquivos de `website/` foram alterados (AccioIcon.tsx, AccioIcon.README.md, index.css, Navbar.tsx, Hero.tsx, Features.tsx, Footer.tsx + o ajuste do MusicPlayerWidget). Nenhum arquivo de servidor, launcher, Supabase ou `.agent/keys` pode entrar.
- Rode de novo: build do website (`tsc -b && vite build`), testes unitários (10/10 Notícias/Editor) e `sync-news-content.mjs --check`. Todos verdes ou pare e reporte.

### 3. Commit e push

- Commit no monorepo com mensagem clara, ex.: `feat(website): sistema AccioIcon animado e navbar reorganizada`.
- Push do monorepo e do subtree `website` seguindo o fluxo já estabelecido do projeto (sem `--force`), para disparar o deploy de produção na Vercel.
- Atualize a documentação de contexto (`.agent`/changelog interno) registrando a entrega: AccioIcon 18 variantes, navbar reorganizada, QA visual aprovado, MusicPlayerWidget 360px corrigido. Sem segredos nos arquivos.

### 4. Verificação em produção (obrigatória)

- Aguarde o deploy da Vercel concluir e verifique https://acciorp.vercel.app/ ao vivo: HTTP 200, novo header com ícones animados, menu sem duplicação de Validação, Painel ADM em uma linha, seletor de casa, Cristais, Bilhete e perfil funcionando, modais sem quebra/overlap.
- Screenshots de produção em desktop (\~1360px) e mobile (\~360px), logado se possível.
- Se o deploy falhar, reporte o erro exato do build da Vercel e corrija na mesma etapa; não declare concluído com deploy quebrado.

### Critérios de aceite desta etapa

1. MusicPlayerWidget contido em 360px, sem sobrepor o card, áudio intacto.
2. Diff só em `website/` (+ docs de contexto), build/testes/sync verdes.
3. Commit + push feitos (hashes reportados), deploy Vercel de produção concluído.
4. Produção verificada ao vivo com screenshots desktop/mobile.
5. Resumo final curto: o que mudou, hashes, URL verificada, qualquer pendência restante nomeada.

### Fora de escopo

Servidor ArcaneMP, launcher, Supabase/migrations, lore, preços de Cristais, novas features. Se algo fora disso parecer necessário, pare e reporte.