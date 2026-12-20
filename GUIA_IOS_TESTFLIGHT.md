# Guia Passo a Passo — Publicar o Atlas Sísmico no iOS (TestFlight / App Store)

Este guia foi pensado para que **não precises de programar nem de ter um Mac**: o GitHub Actions compila, assina e envia a aplicação iOS diretamente para o teu **TestFlight** (App Store Connect).

---

## Resumo do que vais configurar (uma única vez, ~10 minutos)

O projeto iOS nativo (Capacitor 8 + Swift + alertas sísmicos em segundo plano via `BGAppRefreshTask` + `PrivacyInfo.xcprivacy`) já está 100% pronto. Para o GitHub poder enviar a app para a tua conta **Apple Developer**, só precisas de guardar **6 Secrets** no repositório `edgarfigueira/earthquakes-app`:

| Secret no GitHub | O que é |
|---|---|
| `APPLE_TEAM_ID` | O teu **Team ID** da Apple (10 caracteres, ex.: `AB12CD34EF`) |
| `APPLE_API_KEY_ID` | ID da chave API do App Store Connect (ex.: `2X9R4HXF34`) |
| `APPLE_API_ISSUER_ID` | Issuer ID (UUID) da chave API do App Store Connect |
| `APPLE_API_KEY_P8_BASE64` | Ficheiro `.p8` da chave API convertido para Base64 |
| `APPLE_DIST_CERT_P12_BASE64` | Certificado **Apple Distribution** (`.p12`) convertido para Base64 |
| `APPLE_DIST_CERT_PASSWORD` | A palavra-passe que escolheste ao criar o ficheiro `.p12` |

*(Opcional: `APPLE_PROVISIONING_PROFILE_BASE64` — se não o definires, o Xcode gera e atualiza automaticamente o perfil de aprovisionamento usando a chave API!)*

---

## Passo 1 — Registar o identificador da app e criar a app no App Store Connect

1. Acede a **https://developer.apple.com/account/resources/identifiers/list**
2. Clica em **+** → **App IDs** → **App** → **Continue**:
   - **Description:** `Atlas Sismico Global`
   - **Bundle ID (Explicit):** `io.github.edgarfigueira.earthquakes`
   - Em *Capabilities*, confirma que estão ativas (ou ativa se desejado): **Background Modes** é gerido automaticamente pelo `Info.plist`.
   - Clica em **Continue** → **Register**.
3. Anota o teu **Team ID** (aparece no canto superior direito da tua conta Apple Developer, 10 letras/números).
4. Acede a **https://appstoreconnect.apple.com/apps** → clica em **+** → **Nova App**:
   - **Plataforma:** iOS
   - **Nome:** `Atlas Sísmico Global` (ou `Atlas Sísmico`)
   - **Idioma principal:** Português (Portugal)
   - **Bundle ID:** seleciona `io.github.edgarfigueira.earthquakes`
   - **SKU:** `atlas-sismico-global`
   - Clica em **Criar**.

---

## Passo 2 — Criar a Chave API do App Store Connect (`.p8`)

1. No **App Store Connect**, vai a **Utilizadores e Acesso** → separador **Integrações** → **Chaves → App Store Connect API**.
2. Clica em **Gerar chave de API** (ou **+**):
   - **Nome:** `GitHub Actions Atlas Sismico`
   - **Acesso:** **App Manager** (ou **Admin**)
3. Clica em **Descarregar chave de API** — guarda o ficheiro `AuthKey_XXXXXXXXXX.p8` (a Apple só permite descarregar uma vez!).
4. Copia e guarda:
   - **Key ID** (`APPLE_API_KEY_ID`)
   - **Issuer ID** no topo da página (`APPLE_API_ISSUER_ID`)

---

## Passo 3 — Criar o Certificado Apple Distribution (`.p12`)

### Se tens um Mac:
1. Abre **Acesso às Chaves (Keychain Access)** → menu **Acesso às Chaves → Assistente de Certificados → Pedir um certificado a uma autoridade de certificação** → guarda o ficheiro `.certSigningRequest` no disco.
2. Vai a **https://developer.apple.com/account/resources/certificates/add** → escolhe **Apple Distribution** → envia o `.certSigningRequest` → descarrega o ficheiro `distribution.cer`.
3. Faz duplo clique no `distribution.cer` para entrar no Keychain → encontra-o em *Os meus certificados* → clica com o botão direito → **Exportar…** → formato **`.p12`** → define uma palavra-passe forte (`APPLE_DIST_CERT_PASSWORD`).

### Se estás em Windows ou Linux (sem Mac, só com OpenSSL):
```bash
# 1. Criar chave privada + pedido CSR
openssl genrsa -out ios_dist.key 2048
openssl req -new -key ios_dist.key -out ios_dist.csr -subj "/CN=Atlas Sismico Distribution"

# 2. Carregar ios_dist.csr em developer.apple.com -> Certificates -> + -> Apple Distribution
#    e descarregar distribution.cer para a mesma pasta

# 3. Converter para .p12 (vai pedir uma palavra-passe — guarda-a para APPLE_DIST_CERT_PASSWORD)
openssl x509 -in distribution.cer -inform DER -out distribution.pem -outform PEM
openssl pkcs12 -export -inkey ios_dist.key -in distribution.pem -out apple-dist.p12
```

---

## Passo 4 — Converter `.p8` e `.p12` para Base64 e colar nos GitHub Secrets

- **No Mac / Linux:**
  ```bash
  base64 -i AuthKey_XXXXXXXXXX.p8 | tr -d '\n'   # -> APPLE_API_KEY_P8_BASE64
  base64 -i apple-dist.p12 | tr -d '\n'          # -> APPLE_DIST_CERT_P12_BASE64
  ```
- **No Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("AuthKey_XXXXXXXXXX.p8")) | Set-Clipboard
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("apple-dist.p12")) | Set-Clipboard
  ```

Depois, no repositório **https://github.com/edgarfigueira/earthquakes-app/settings/secrets/actions**:
- Clica em **New repository secret** e adiciona os 6 secrets da tabela do início deste guia.
- **Nunca** carregues os ficheiros `.p8`, `.p12` ou `.key` diretamente para o Git!

---

## Passo 5 — Compilar e enviar para o TestFlight (1 clique!)

1. Vai ao separador **Actions** do repositório `edgarfigueira/earthquakes-app`.
2. Seleciona **Build iOS App & Upload to TestFlight** → clica em **Run workflow** (deixa marcada a opção de envio para TestFlight).
3. Em ~5–8 minutos o GitHub compila a app em `macos-latest`, assina-a e envia-a automaticamente para o teu **App Store Connect → TestFlight**.

---

## Passo 6 — Gerar o Link Público do TestFlight para o botão do teu Portfólio

1. No **App Store Connect → TestFlight**, assim que a build terminar de processar (~5–10 min):
   - Em **Testes Externos**, cria um grupo (ex.: *Público Geral*), adiciona esta build e envia para a breve revisão beta do TestFlight (a primeira revisão costuma demorar 24h; depois o link fica ativo permanentemente!).
   - Ativa **Ativar link público** — a Apple gera um link no formato:
     `https://testflight.apple.com/join/XXXXXXXX`
2. Copia esse link (ou envia-mo aqui no chat!) para ativarmos imediatamente o botão **App iOS (TestFlight)** ao lado do botão Android `.APK` no teu portfólio!
