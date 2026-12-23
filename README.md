# Gerador de banners

Site interno para montar banners de 1600×640 (ou 3200×1280 em HD) para o Discord.

## Como usar

1. **Modelo**: escolha o visual.
2. **Personagem**: abra uma pasta do catálogo ou adicione imagens (escolher, soltar ou colar com Ctrl+V). O fundo é tirado sozinho, no próprio navegador.
3. **Texto** e **Cores**: troque o nome, a letra e as cores.
4. **Baixar**.

As imagens que você adiciona ao catálogo ficam salvas só no navegador em que você adicionou.

Se o nome do arquivo tiver o nome do personagem (`kunigami-3.png`), ele vai para a pasta certa sozinho.

## Publicar no Cloudflare

Igual ao `astralsite`: Workers & Pages → Create → Import a repository → escolha este repositório.

- Build command: vazio
- Deploy command: `npx wrangler deploy`

Não precisa de banco nem de variáveis. Depois disso, todo envio para o GitHub atualiza o site.

O repositório é privado, mas o endereço do Cloudflare abre para qualquer pessoa que tenha o link. O arquivo `public/_headers` pede para o Google não listar o site.

## Pastas

| Pasta | O que tem |
|---|---|
| `public/` | o site |
| `public/cena` | fundos dos modelos |
| `public/gente` | personagens que já vêm no catálogo |
| `public/fontes` | letras |
| `public/mini` | miniaturas dos modelos |
| `public/ia` | recorte automático, dividido em partes |
