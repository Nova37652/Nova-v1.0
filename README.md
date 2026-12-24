# Nova AI

**Never put your API key in any file you upload to GitHub.**

## Put it online (Render)
1. Upload these files to a GitHub repository, keeping the `public` folder.
2. On render.com, create a **Web Service** from the repository.
3. Build command: `npm install`. Start command: `npm start`.
4. Add environment variables `OPENAI_API_KEY` and `NOVA_PASSWORD` (make up a long password).
5. Deploy and open the link. Nova asks for the password on your first message.

GitHub Pages alone will not work, because it cannot run `server.js`.

## Run on your computer
Install Node 22.9 or newer, copy `.env.example` to `.env`, fill it in, run `npm start` and open http://localhost:3000.

## Good to know
- Set a spending limit in your OpenAI account.
- The Nova sign-up accounts live only in each browser. The server password is what protects your key.
- To change models, set `OPENAI_MODEL` or `OPENAI_IMAGE_MODEL`.
