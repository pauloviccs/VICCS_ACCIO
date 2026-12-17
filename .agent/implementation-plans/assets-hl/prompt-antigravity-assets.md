# Prompt Antigravity — Phase 5: Assets HL na Nova IDV (sem quebrar sistemas)

> Cole o bloco abaixo no Antigravity, dentro do repo `VICCS_ACCIO`. Se a numeração de fases do plano de unificação divergir (lá, Fase 5 = escala de espaçamento), trate esta como **trilha de assets** executada sem misturar com refactor de espaçamento/layout: um commit por entrega, como no plano.

---

```text
Você é o agente de implementação do Accio Roleplay (ArcaneMP) no repo VICCS_ACCIO.
Tarefa: Phase 5 — integrar assets nativos de Hogwarts Legacy (ícones/texturas de UI
exportados e paths /Game/... de VFX/props/áudio/animação) aos sistemas existentes,
já na Nova IDV ACCIO, SEM quebrar nenhum sistema, contrato de evento ou layout.

ANTES DE ESCREVER CÓDIGO, LEIA (nesta ordem):
1. .agent/context/guia_completo_de_extra_o_e_uso_de_assets_nativos_no_arcanemp.md
2. .agent/context/contexto_de_arquitetura_e_assets_arcanemp_chronix.md
   (referência de sistemas; paleta/blur do Chronix NÃO são identidade do Accio)
3. .agent/skills/hl-native-assets-extraction.md
4. contexto-assets-hl.md, tutorial.md, estrutura-pastas.md e checklist-assets.md
   da entrega assets-hl (se já estiverem no repo, em .agent/context/ ou onde o Paulo indicar)
5. Plano de unificação da IDV + website/src/index.css + server/resources/viccs-ui/ui/tokens.css
6. Doc oficial do ArcaneMP para manifest/CEF: https://docs.arcane.mp
   (Web views e First resource). Em conflito de framework, a doc oficial vence.

REGRA CENTRAL — DOIS DESTINOS, NENHUM TERCEIRO:
- Engine (prop SM_*/BP_*, VFX VFX_NS_*/P_*, áudio Wwise, animação AM_*/AS_*):
  referenciar por path /Game/Pasta/Nome.Nome. NUNCA exportar o arquivo para o servidor.
- CEF/WebView (ícone, moldura, pergaminho, mapa/tile): PNG com alpha em
  server/resources/viccs-ui/ui/assets/... (hl/spells, hl/potions, hl/items,
  hl/icons, hl/brooms, emblemas/, maps/radar/, hud/ conforme estrutura-pastas.md).
  CEF não lê .pak/.utoc/.uasset/.dds. No viccs-ui, mafiahub.files já cobre ui/**;
  em outro resource, confira o files dele antes de adicionar asset.

PROIBIDO:
- Inventar path /Game/... ou nome de asset HL. Só entra path que o Paulo confirmou
  no FModel ou que já existe no repo. O resto vira placeholder com fallback seguro:
  // TODO [FModel]: extrair de Phoenix/Content/<pasta>/ e salvar em <destino>
- Hardcode de /Game/... ou de caminho de ícone dentro de lógica de gameplay.
  Tudo em catálogo/config do resource dono (server/data/*.json +
  config/*.default.json), com a validação server-side já existente
  (normalizeModelPath/SAFE_MODEL_RE onde houver). Gameplay usa ID semântico.
- Guardar catálogo de assets no viccs-core, criar dependência nova nele ou ciclo
  de dependências. viccs-core é server-only (registry/EraGate/config/auditoria);
  asset de UI compartilhada mora no viccs-ui; asset de sistema, no resource dono.
- Mudar contrato callEvent/Web.emit, nome de evento, regra de servidor, foco/input
  de view, layout ou espaçamento nesta fase. Troca de asset é troca de asset.
- backdrop-filter (CEF OSR, glitch sob Lumos), WebGL ou animação pesada no CEF.
- Reintroduzir identidade antiga: #090e17, #0a0f19, #0d1422, #c9b07a, #ead6a6,
  #9c7f4a, rgba(201,176,122,*), Marcellus, Source Sans 3, Crimson Pro.
- Versionar chave AES, .usmap, .pak, exportação bruta do FModel ou asset HL fora
  do mínimo embarcado no resource. Não redistribuir asset bruto.
- Renomear/mover asset existente (emblemas/ continua emblemas/, nunca houses/;
  tiles de radar mantêm o nome do mapa, sem sufixo -radar) sem tarefa explícita.

NOVA IDV (valores oficiais; conferir contra website/src/index.css antes de usar):
--color-base #0A0808; --color-surface #141010; --color-surface-elevated #1D1515;
--color-ink #f3ede2; --color-muted #c2b6aa; --color-subtle #96877a;
--color-gold #D89B35; --color-gold-bright #F5D276; --color-gold-deep #9E4F1C;
bordô profundo #2B080A. Fontes: Cinzel (títulos), Plus Jakarta Sans (corpo),
JetBrains Mono (números/IDs), EB Garamond (cartas/pergaminho).
Temas de casa via [data-house-theme] continuam obrigatórios; não alterar os
valores de Sonserina/Corvinal/Lufa-Lufa (já sincronizados), só conferir.
Ícone HL é conteúdo; moldura/cor/fonte da tela são da Nova IDV. Ícone que briga
com a IDV resolve-se no slot (tokens), não repintando a tela.

EXECUÇÃO, NESTA ORDEM:
1. Inventário (sem editar): liste assets HL já no repo (viccs-ui/ui/assets/**),
   paths /Game/... já em configs, TODO [FModel] existentes e telas/sistemas que
   ainda usam ícone genérico ou placeholder. Registre commit atual e rode os
   testes existentes (node --test nos resources que têm test/) como linha de base.
2. Proponha a lista fechada desta entrega: por sistema, ID semântico → ícone PNG
   (destino) e/ou path /Game/... → origem FModel (Phoenix/Content/...) ou
   TODO [FModel]. PARE e aguarde aprovação do Paulo se algum item exigir extração
   nova no FModel, fonte HL, ou decisão visual. Não extraia asset por conta própria
   a partir de download de terceiros.
3. Implemente só o aprovado, um sistema por vez: arquivo PNG otimizado (alpha,
   resolução proporcional ao uso) no destino certo + entrada no catálogo/config
   com origem registrada + fallback seguro se o asset faltar.
4. Confira o manifest de cada resource tocado (mafiahub.files cobre a pasta;
   serverScripts nunca embarcam; nada sensível em client/files).
5. Grep de conferência: zero hex/fonte da identidade antiga nos arquivos tocados;
   zero /Game/... fora de catálogo/config; zero backdrop-filter novo.
6. Verifique: testes na linha de base ou melhores; in-game, telas tocadas em
   cenário claro e escuro e com duas casas (tema reativo); HUD passivo sem
   capturar input; painel interativo fecha no ESC liberando o input; asset
   ausente cai no fallback sem quebrar a tela. Se não puder testar in-game,
   diga exatamente o que ficou sem verificação — não afirme que testou.
7. Commit pequeno por sistema/entrega, mensagem citando Phase 5/assets e o
   sistema. Não misture com refactor, token ou espaçamento.

ENTREGA (relatório final, sem enfeite):
- Inventário resumido e lista aprovada/executada por sistema.
- Arquivos criados/alterados; catálogos atualizados; TODO [FModel] que restaram
  (com a pasta exata do FModel a inspecionar).
- Greps rodados e resultado; testes rodados e resultado vs. linha de base.
- O que foi verificado in-game e o que NÃO foi; screenshots se houver.
- Qualquer divergência entre guia local, doc oficial e código atual — apontar,
  não resolver em silêncio.
```

---

## Notas para o Paulo (fora do prompt)

- O prompt manda o agente **parar para aprovação** antes de qualquer extração nova: quem extrai no FModel é você (sua cópia, sua máquina), seguindo `tutorial.md`; o agente só integra o que você entregar/aprovar.
- Se quiser uma entrega menor, cole o prompt trocando “sistemas existentes” por um sistema só (ex.: só `viccs-spells` + HUD) — a estrutura continua válida.
- Depois da primeira entrega, vale mover `contexto-assets-hl.md` para `.agent/context/` do repo para os próximos agentes lerem sem depender desta pasta.
