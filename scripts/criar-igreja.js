// Cria a conta de uma igreja para entrar no painel web (/admin), ou muda-lhe a senha.
//
//   npm run criar-igreja -- "Nome da igreja" 841234567 a-senha
//   npm run criar-igreja -- "Semente Universal" 840000000 a-senha super   (conta que gere as igrejas)
//
// Se o telefone ja existir, o nome e a senha sao substituidos.
const { fechar } = require('../src/bd');
const igrejas = require('../src/igrejas');

async function principal() {
  const [nome, telefone, senha, tipo] = process.argv.slice(2);
  if (!nome || !telefone || !senha) {
    console.error('Uso: npm run criar-igreja -- "Nome da igreja" 841234567 a-senha');
    process.exitCode = 1;
    return;
  }
  const numero = await igrejas.guardar(nome, telefone, senha, tipo === 'super');
  console.log(`Igreja "${nome}" pronta. Entra no painel com o telefone ${numero} e a senha escolhida.`);
}

principal()
  .catch((erro) => { console.error('Nao foi possivel:', erro.message); process.exitCode = 1; })
  .finally(fechar);
