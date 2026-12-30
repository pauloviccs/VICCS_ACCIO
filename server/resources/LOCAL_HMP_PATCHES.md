# Local HMP Patches (`ArcaneMP v1.20.3` / HMP `0.12.0`)

Patches locais mínimos aplicados na Fase 1 (Frente A) para alinhar os manifestos `package.json` aos exports que os próprios scripts `dist/client.js` já registram em runtime.

> Ao atualizar os pacotes `hmp-*` no futuro, verifique se o upstream passou a declarar esses exports; caso contrário, reaplique os patches abaixo.

| Pacote | Versão HMP | Export adicionado em `mafiahub.exports` | Origem já existente no `dist/client.js` | Motivo |
| --- | --- | --- | --- | --- |
| `hmp-progression` | `0.12.0` | `clientStatus` | `dist/client.js:322` (`Exports.register("clientStatus", ...)`) | Silenciar aviso/divergência de export não declarado no manifesto |
| `hmp-interact` | `0.12.0` | `setStandalonePrompt` | `dist/client.js:292` (`Exports.register("setStandalonePrompt", ...)`) | Alinhar export client-side usado por prompts independentes |
| `hmp-doors` | `0.12.0` | `list`, `labels` | `dist/client.js:287-288` (`Exports.register("list", ...)` e `Exports.register("labels", ...)`) | Alinhar exports client-side já registrados |
