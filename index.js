require("dotenv").config();
const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const sqlite3 = require("sqlite3").verbose();
const fetch = require("node-fetch");
const cron = require("node-cron");
const db = new sqlite3.Database("./gastos.db");

db.serialize(() => {
    db.run("CREATE TABLE IF NOT EXISTS users (token TEXT PRIMARY KEY, is_premium INTEGER DEFAULT 0)");
    db.run("CREATE TABLE IF NOT EXISTS gastos (id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT, valor REAL, categoria TEXT, data TEXT)");
});

function ensureUser(token) {
    db.run("INSERT OR IGNORE INTO users(token) VALUES(?)", [token]);
}

async function IA_LOCAL(prompt) {
    try {
        const response = await fetch("http://127.0.0.1:1234/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model: "lmstudio-local",
                messages: [
                    { role: "system", content: "Você é way.sovi, uma assistente financeira offline, carismática, amigável, cheia de emojis e muito educada." },
                    { role: "user", content: prompt }
                ],
                temperature: 0.7
            })
        });

        const data = await response.json();
        return data.choices?.[0]?.message?.content || "Não consegui responder agora 😊";
    } catch (e) {
        console.log("Erro IA LOCAL:", e);
        return "⚠️ A IA offline não está rodando. Abra o LM Studio e clique em 'Start Server'.";
    }
}

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: true, args: ["--no-sandbox"] }
});

client.on("qr", qr => {
    console.log("Escaneie o QR:");
    qrcode.generate(qr, { small: true });
});

client.on("ready", () => console.log("way.sovi Online! 🚀"));

function menuPrincipal(nome) {
    return `
🌟 *WAY.SOVI — ASSISTENTE FINANCEIRO OFFLINE* 🌟
Olá, *${nome}*! 👋

✨ Aqui está o que posso fazer por você:

💸 *Gastos*
• gastei 20 mercado
• paguei 50 gasolina
• comprei 15 doce

💰 *Entradas*
• recebi 200 uber
• entrada 500 salario
• ganhei 50 aposta

📊 *Relatórios*
• relatório diário
• relatório semanal
• relatório mensal
• relatório total

💵 *Saldo*
• saldo

🧠 *IA Offline*
• "como posso economizar mais?"
• "qual minha maior categoria de gasto?"
• "me ajuda a organizar minhas contas?"

Categorias são totalmente LIVRES!  
Você cria elas automaticamente ao registrar um gasto 😎🔥
    `;
}

client.on("message", async (msg) => {

    const token = msg.from;
    ensureUser(token);

    const nome = msg._data?.notifyName || "usuário";
    const texto = msg.body?.toLowerCase()?.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || "";

    // MENU
    if (["oi", "menu", "help", "ajuda"].includes(texto)) {
        return msg.reply(menuPrincipal(nome));
    }

    // SALDO
    if (texto.includes("saldo")) {
        db.get(
            `SELECT
                (SELECT SUM(valor) FROM gastos WHERE token=? AND valor>0) -
                (SELECT SUM(abs(valor)) FROM gastos WHERE token=? AND valor<0)
            AS saldo`,
            [token, token],
            (err, row) => {
                const saldo = row?.saldo || 0;
                msg.reply(`💰 Seu saldo atual é: *R$ ${saldo.toFixed(2)}*`);
            }
        );
        return;
    }

    // RELATÓRIOS
    if (texto.includes("relatorio")) {

        let tipo = null;

        if (texto.includes("dia")) tipo = "dia";
        if (texto.includes("semana")) tipo = "semana";
        if (texto.includes("mes")) tipo = "mes";
        if (texto.includes("total")) tipo = "total";

        const filtros = {
            dia: "date(data)=date('now','localtime')",
            semana: "date(data)>=date('now','-6 days','localtime')",
            mes: "strftime('%Y-%m',data)=strftime('%Y-%m','now','localtime')",
            total: "1=1"
        };

        const nomeRel = {
            dia: "📅 HOJE",
            semana: "🗓️ ÚLTIMOS 7 DIAS",
            mes: "📆 ESTE MÊS",
            total: "🌍 TOTAL GERAL"
        };

        db.get(`SELECT SUM(valor) AS total FROM gastos WHERE token=? AND ${filtros[tipo]}`,
            [token],
            (err, row) => {
                const total = row?.total || 0;

                db.all(`SELECT valor, categoria FROM gastos WHERE token=? AND ${filtros[tipo]}`,
                    [token],
                    (err2, itens) => {

                        if (!itens || itens.length === 0) {
                            return msg.reply(`${nomeRel[tipo]}\nComando inválido, tente usar; 
                                
                                
📊 Relatórios
• relatório diário
• relatório semanal
• relatório mensal
• relatório total

`);
                        }

                        let lista = itens.map(i =>
                            `• *${i.categoria}* — R$ ${Math.abs(i.valor).toFixed(2)}`
                        ).join("\n");

                        msg.reply(`${nomeRel[tipo]}\n\nTotal: *R$ ${total.toFixed(2)}*\n\n${lista}`);
                    }
                );
            }
        );

        return;
    }

    const temNumero = /(\d+[.,]?\d*)/.test(texto);
    const despesa = /(gastei|paguei|compra|custo|gasto)/.test(texto);
    const entrada = /(recebi|ganhei|entrada|pix|salario|venda)/.test(texto);

    if (temNumero && (despesa || entrada)) {

        let valor = parseFloat(texto.match(/(\d+[.,]?\d*)/)[1].replace(",", "."));

        const partes = texto.split(" ");
        const categoria = partes[partes.length - 1]; // categoria livre

        if (despesa) valor = -valor;

        db.run(
            "INSERT INTO gastos(token, valor, categoria, data) VALUES (?, ?, ?, datetime('now','localtime'))",
            [token, valor, categoria]
        );

        return msg.reply(`✔ Registrado em *${categoria}* — R$ ${Math.abs(valor).toFixed(2)} 😎`);
    }

    const resposta = await IA_LOCAL(texto);
    msg.reply(resposta);
});


cron.schedule("50 23 * * *", () => {
    console.log("Cron ativo (placeholder).");
});

client.initialize();
