const cron = require("node-cron");
const db = require("./database");
const { client } = require("./index");

function enviarRelatorios() {
    db.all("SELECT token FROM users WHERE is_premium = 1", [], (err, users) => {

        users.forEach(u => {
            db.get(
                "SELECT SUM(valor) AS total FROM gastos WHERE token = ? AND strftime('%m',data)=strftime('%m','now')",
                [u.token],
                (err, row) => {
                    const total = row?.total ?? 0;
                    client.sendMessage(u.token, `📊 *Relatório Mensal*\nTotal gasto: R$ ${total.toFixed(2)}`);
                }
            );
        });

    });
}

// executa todo dia 28–31 às 23:55 e confere se é o último dia
cron.schedule("55 23 28-31 * *", () => {
    const hoje = new Date();
    const amanha = new Date(hoje);
    amanha.setDate(hoje.getDate() + 1);

    if (amanha.getMonth() !== hoje.getMonth()) {
        enviarRelatorios();
    }
});
