# Burlómetro

Cole uma mensagem suspeita, ou uma captura de ecrã, e o Burlómetro diz se parece burla e porquê. É grátis e não precisa de conta.

**https://burlometro.netlify.app**

No telemóvel pode ser instalado como aplicação. No Android, depois de instalado, aparece no menu Partilhar: basta partilhar a mensagem com o Burlómetro.

## Como funciona

O site está em `site/` (HTML, CSS e JavaScript, sem build). A análise é feita pelo Gemini 3.5 Flash-Lite, através de uma função do Netlify em `netlify/functions/api.mjs`, que guarda a chave da API e conta os pedidos. O texto das imagens é lido no próprio browser com o Tesseract.js, por isso as imagens nunca são enviadas.

Há 500 análises por dia para toda a gente, e no máximo 30 por endereço IP. O contador recomeça à meia-noite da Califórnia, quando a Google renova a quota. As mensagens não são guardadas.

## Correr no computador

Precisa do Node.js 22.12 ou mais recente e de uma chave do [Google AI Studio](https://aistudio.google.com/apikey), num ficheiro `.env`:

```
GEMINI_API_KEY=a-sua-chave
```

Depois:

```bash
npm install
npx netlify-cli dev
```

Os testes correm com `npm test`. No Netlify, a chave fica nas variáveis de ambiente do projeto, com o mesmo nome.

## Licença

[MIT](LICENSE)
