# Estrutura do projeto Orbit Launcher

Extensão do GNOME Shell que mostra atalhos rápidos em dois anéis 3D (abre com **Super+Z**).

- Identificador: `orbitlauncher@pedrovaptbr.github.io`
- Repositório: https://github.com/Pedrovaptbr/orbitlauncher
- GNOME Shell: 51

## Pastas e arquivos

```
Gnome Extension/
├── extension.js        liga/desliga a extensão e registra o atalho
├── prefs.js            janela de configurações
├── stylesheet.css      cores e tamanhos padrão
├── metadata.json       ficha da extensão (nome, versão, link, configurações)
├── lib/                as peças da roleta
│   ├── launcher.js     a roleta aberta: tela, teclado, mouse e os dois anéis
│   ├── ring.js         um anel 3D: posição, tamanho e quem fica na frente
│   ├── categories.js   as 5 categorias e os itens de cada uma
│   ├── order.js        a ordem das categorias e dos itens nos anéis (usada também nas configurações)
│   ├── actions.js      o que cada item faz (som, tela, sistema, energia, comandos)
│   ├── look.js         cores, fonte e o texto com contorno
│   ├── systemInfo.js   CPU, memória, temperatura e bateria
│   └── utils.js        funções pequenas usadas em vários arquivos
├── schemas/            lista de configurações (atalho, cores, comandos...)
├── sounds/click.wav    som de clique padrão
├── po/                 traduções
│   ├── orbitlauncher.pot   modelo com todos os textos em inglês
│   └── pt_BR.po            tradução para português
├── LICENSE             licença GPL-2
├── README.md           descrição para o GitHub (inglês e português)
├── ESTRUTURA.md        este arquivo
└── .gitignore          o que não vai para o GitHub
```

### Gerados automaticamente (não vão para o GitHub)

| Pasta / arquivo | O que é |
|---|---|
| `schemas/gschemas.compiled` | configurações compiladas |
| `locale/` | tradução compilada (`.mo`) |
| `dist/` | o zip para enviar ao extensions.gnome.org |
| `.idea/`, `.venv/` | arquivos do PyCharm e do ambiente Python (onde está o `shexli`) |

## Como as peças se conectam

1. `extension.js` registra o atalho. Ao apertar, cria um `Launcher` (`lib/launcher.js`).
2. O `Launcher` monta dois `Ring` (`lib/ring.js`): o de cima com as categorias e o de baixo com os itens.
3. As categorias e itens vêm de `lib/categories.js`.
4. Quando um item é escolhido, ele chama uma função de `lib/actions.js`.
5. As cores e a fonte vêm de `lib/look.js`, que lê as configurações.

Exemplo: para adicionar um item novo, coloque ele em `categories.js` e o que ele faz em `actions.js`.

## Comandos úteis

Rodar dentro da pasta do projeto.

**Compilar as configurações** (depois de mudar `schemas/`):
```bash
glib-compile-schemas schemas/
```

**Atualizar as traduções** (depois de mudar textos no código):
```bash
xgettext --from-code=UTF-8 --language=JavaScript --keyword=_ --no-wrap --package-name="Orbit Launcher" -o po/orbitlauncher.pot extension.js prefs.js lib/*.js
msgmerge --update --backup=none po/pt_BR.po po/orbitlauncher.pot
mkdir -p locale/pt_BR/LC_MESSAGES
msgfmt -o locale/pt_BR/LC_MESSAGES/orbitlauncher@pedrovaptbr.github.io.mo po/pt_BR.po
```

**Gerar o zip:**
```bash
gnome-extensions pack --podir=po --extra-source=lib --extra-source=sounds --force --out-dir=dist .
```

**Verificar o zip antes de enviar:**
```bash
.venv/bin/shexli dist/*.zip
```
O aviso `EGO-M-004` sobre `shell-version` é alarme falso: o GNOME 51 já foi lançado.

**Recarregar a extensão para testar:**
```bash
gnome-extensions disable orbitlauncher@pedrovaptbr.github.io
gnome-extensions enable orbitlauncher@pedrovaptbr.github.io
```

**Ver erros:**
```bash
journalctl --user -f -o cat | grep -i -A5 "JS ERROR\|orbit"
```

## Instalação de teste (só neste PC)

A extensão instalada fica em `~/.local/share/gnome-shell/extensions/orbitlauncher@pedrovaptbr.github.io/`.
Ela não tem cópia dos arquivos: tem atalhos que apontam para esta pasta do projeto. Por isso, mudar algo aqui e rodar o comando de recarregar já basta para testar, sem sair da sessão.

Arquivos que existem só lá (não vão no zip nem para o GitHub):

- `extension.js`: carregador que importa o código novo a cada recarga.
- `src/extension.js`: ajudante que cria um atalho `snap-<hora>` para o projeto, para o GNOME ler de novo os arquivos da `lib/`.

Atenção: o botão **Remover** da tela de Extensões apaga essa pasta. Para só desligar, use a chavinha.
