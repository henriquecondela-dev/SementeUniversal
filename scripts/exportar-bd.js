// Exporta a base de dados do .env para um ficheiro .sql (estrutura + dados), que se pode
// importar no phpMyAdmin do XAMPP ou com: mysql -u root semente_db < ficheiro.sql
//
//   node scripts/exportar-bd.js            tudo menos o texto da Biblia (ficheiro pequeno)
//   node scripts/exportar-bd.js --biblia   tudo, incluindo a Biblia (cerca de 15 MB)
//
// A Biblia tambem se repoe sem exportacao: npm run importar-biblia -- pt
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2');
const { consultar, fechar } = require('../src/bd');

// Pela ordem em que podem ser criadas (as que dependem de outras vem depois)
const TABELAS = ['igrejas', 'chamadas_agendadas', 'membros','contactos', 'sms_enviados', 'audios', 'chamadas', 'leituras', 'capitulos_lidos', 'leitura_progresso', 'leitura_respostas', 'conquistas', 'quiz_perguntas', 'quiz_respostas', 'conteudos', 'biblia_versiculos'];
const LINHAS_POR_INSERT = 500;

async function principal() {
  const comBiblia = process.argv.includes('--biblia');
  const pasta = path.join(__dirname, '..', 'database', 'exportacoes');
  fs.mkdirSync(pasta, { recursive: true });
  const agora = new Date();
  const carimbo = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}_${String(agora.getHours()).padStart(2, '0')}${String(agora.getMinutes()).padStart(2, '0')}`;
  const ficheiro = path.join(pasta, `semente_${carimbo}${comBiblia ? '_com-biblia' : ''}.sql`);
  const saida = fs.createWriteStream(ficheiro);

  saida.write(`-- Semente Universal: exportacao de ${agora.toLocaleString('pt-PT')}\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n`);

  const existentes = (await consultar('SHOW TABLES')).map((linha) => Object.values(linha)[0]);
  for (const tabela of TABELAS.filter((nome) => existentes.includes(nome))) {
    const [criar] = await consultar(`SHOW CREATE TABLE \`${tabela}\``);
    // Tira os pormenores proprios do TiDB, para o ficheiro entrar tambem no MySQL/MariaDB do XAMPP
    const estrutura = criar['Create Table'].replace(/\/\*T!.*?\*\//g, '').replace(/ COLLATE[= ]utf8mb4_bin/g, '');
    saida.write(`DROP TABLE IF EXISTS \`${tabela}\`;\n${estrutura};\n\n`);

    if (tabela === 'biblia_versiculos' && !comBiblia) {
      saida.write('-- Texto da Biblia nao incluido. Repor com: npm run importar-biblia -- pt (e en, sena)\n\n');
      console.log(`${tabela}: so a estrutura`);
      continue;
    }

    const linhas = await consultar(`SELECT * FROM \`${tabela}\``);
    for (let i = 0; i < linhas.length; i += LINHAS_POR_INSERT) {
      const valores = linhas.slice(i, i + LINHAS_POR_INSERT).map((linha) => `(${Object.values(linha).map((valor) => mysql.escape(valor)).join(', ')})`);
      saida.write(`INSERT INTO \`${tabela}\` VALUES\n${valores.join(',\n')};\n`);
    }
    saida.write('\n');
    console.log(`${tabela}: ${linhas.length} linhas`);
  }

  saida.write('SET FOREIGN_KEY_CHECKS = 1;\n');
  await new Promise((terminar) => saida.end(terminar));
  console.log(`\nExportado para ${ficheiro} (${(fs.statSync(ficheiro).size / 1024).toFixed(0)} KB)`);
}

principal()
  .catch((erro) => {
    console.error('Erro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
