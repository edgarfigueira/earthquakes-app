# Guia Passo a Passo — Atlas Sísmico (App Android & iPhone/iPad)

Este guia foi escrito em português simples para poderes **descarregar a app Android (`.apk`)**, **publicar tudo no teu site** e explicar aos teus visitantes como instalar a aplicação no telemóvel ou tablet — **sem precisares de instalar o Android Studio nem de programar**.

---

## 1. Como descarregar o `.apk` e o pacote do site no GitHub

Sempre que houver uma atualização no projeto, o GitHub cria automaticamente os ficheiros prontos a usar na nuvem (demora cerca de 2 a 4 minutos).

### Forma mais rápida (pela página de *Releases*):
1. Abre a página do projeto no GitHub:
   `https://github.com/edgarfigueira/earthquakes-app/releases`
2. Na versão mais recente no topo da página (**Latest**), clica em **Assets** (se estiver recolhido).
3. Vais ver os ficheiros prontos para descarregar:
   * **`atlas-sismico-debug.apk`** — A aplicação Android pronta para testar e instalar.
   * **`atlas-sismico-pwa-web.zip`** — A versão web/PWA pronta para colocar no teu site (funciona em iPhone, iPad, Android e computador).
   * *(Opcional)* **`atlas-sismico-release.apk`** — Aparece automaticamente se mais tarde configurares a assinatura final (ver secção 4).

### Forma alternativa (se quiseres gerar uma compilação manual):
1. No GitHub, abre o separador **Actions** no topo do repositório.
2. No menu esquerdo, clica em **Build Android APK & PWA Bundle**.
3. Clica no botão **Run workflow** → **Run workflow**.
4. Quando o círculo ficar verde (✓), clica nessa execução e descarrega os ficheiros na secção **Artifacts** no fundo da página (ou diretamente em **Releases**).

---

## 2. Como publicar o `.apk` e a versão PWA no teu site

Para que qualquer pessoa consiga usar e instalar a app a partir do teu site, só precisas de colocar os dois ficheiros num servidor com **HTTPS** (como o teu portfólio no GitHub Pages ou qualquer alojamento web moderno).

### A) Publicar a versão PWA (para iPhone, iPad e navegador)
1. Descarrega o ficheiro **`atlas-sismico-pwa-web.zip`** da página *Releases* do GitHub.
2. Descomprime o `.zip` no teu computador — vais obter ficheiros como `index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `data/`, `icons/` e `vendor/`.
3. Coloca esses ficheiros numa pasta do teu site, por exemplo:
   `https://o-teu-site.pt/atlas-sismico/`
4. **Pronto!** Quem abrir esse endereço no telemóvel vê logo a aplicação em ecrã inteiro, pronta a instalar no ecrã principal.

> **Nota importante:** A versão PWA exige que o endereço comece por **`https://`** (o cadeado de segurança no navegador) para ativar o botão de instalação e o GPS.

### B) Publicar o ficheiro `.apk` (para instalação direta em Android)
1. Coloca o ficheiro `atlas-sismico-debug.apk` (ou `atlas-sismico-release.apk`) numa pasta de downloads do teu site — **ou** usa diretamente o link permanente do GitHub Releases:
   `https://github.com/edgarfigueira/earthquakes-app/releases/latest/download/atlas-sismico-debug.apk`
2. No teu site, cria um botão simples **"Descarregar App Android (.apk)"** a apontar para esse ficheiro, e um segundo botão **"Abrir / Instalar no iPhone e iPad"** a apontar para o endereço da PWA (passo A).

---

## 3. Como os utilizadores instalam a app

Podes copiar estas instruções curtas diretamente para a página de download do teu site:

### Em telemóveis e tablets Android (instalação do `.apk`)
1. No telemóvel Android, toca no botão **Descarregar App Android (.apk)** no site.
2. Quando o download terminar, toca na notificação do ficheiro `atlas-sismico-debug.apk` (ou abre a pasta **Transferências / Ficheiros**).
3. Na primeira vez, o Android pode mostrar um aviso de segurança (*"Por segurança, o seu telemóvel não tem permissão para instalar apps desconhecidas a partir desta fonte"*).
   * Toca em **Definições**, ativa a opção **Permitir a partir desta fonte** (para o navegador que usaste, ex.: Chrome) e volta atrás.
4. Toca em **Instalar** e aguarda alguns segundos.
5. O ícone **Atlas Sísmico** aparece no menu de aplicações como qualquer app nativa!

*(Nota: utilizadores Android também podem instalar a versão PWA pelo Chrome tocando no menu `⋮` → **Adicionar ao ecrã principal / Instalar app**, sem sequer descarregar o `.apk`.)*

### Em iPhone e iPad (instalação gratuita via Safari — PWA)
No iPhone e iPad a Apple não permite ficheiros `.apk`, mas a versão PWA instala-se como uma app em ecrã inteiro, com ícone próprio e sem barras do navegador:
1. Abre o endereço da app no **Safari** (é importante usar o Safari no iOS/iPadOS).
2. Toca no botão **Partilhar** (o quadrado com uma seta para cima, na barra inferior do iPhone ou superior do iPad).
3. Desliza para baixo e toca em **Adicionar ao ecrã principal** (*Add to Home Screen*).
4. Confirma o nome **Atlas Sísmico** e toca em **Adicionar**.
5. A aplicação fica instalada no ecrã principal e abre em ecrã inteiro, igual a uma app da App Store.

---

## 4. (Quando quiseres) Como assinar a versão final do `.apk` em segurança

O ficheiro `atlas-sismico-debug.apk` serve perfeitamente para testar no teu telemóvel e partilhar com amigos. Quando quiseres publicar uma **versão final assinada** (recomendada para distribuição pública estável e futuras atualizações sem desinstalar a app):

1. Gera uma chave de assinatura privada (`.keystore`) no teu computador (nunca a carregues para o GitHub!):
   ```bash
   keytool -genkeypair -v -keystore atlas-sismico.keystore -alias atlas-sismico -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Converte o ficheiro `.keystore` para texto Base64:
   * **Linux/macOS:** `base64 -w 0 atlas-sismico.keystore` (ou `base64 -i atlas-sismico.keystore` no Mac)
   * **Windows (PowerShell):** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("atlas-sismico.keystore"))`
3. No GitHub, vai a **Settings → Secrets and variables → Actions → New repository secret** e adiciona estes 4 segredos:
   * `ANDROID_KEYSTORE_BASE64` — o texto Base64 obtido no passo 2
   * `ANDROID_KEYSTORE_PASSWORD` — a palavra-passe do keystore
   * `ANDROID_KEY_ALIAS` — o alias escolhido (ex.: `atlas-sismico`)
   * `ANDROID_KEY_PASSWORD` — a palavra-passe da chave
4. Da próxima vez que o workflow correr, o GitHub cria automaticamente o **`atlas-sismico-release.apk`** assinado e seguro, mantendo a chave 100% fora do código.

---

## 5. Personalizar o ícone ou o ecrã de arranque

Se quiseres trocar o ícone ou a imagem inicial da app no futuro:
1. Substitui as imagens na pasta `resources/` (`icon-only.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`, `splash-dark.png`) e em `www/icons/`.
2. Faz *commit* no GitHub — o workflow regenera automaticamente todos os tamanhos para Android!
