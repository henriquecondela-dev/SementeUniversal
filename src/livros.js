// Livros da Biblia pela ordem habitual. "codigo" e o que esta na tabela biblia_versiculos.
// Nomes curtos e sem acentos, para caberem no ecra USSD. testamento: 1 = Antigo, 2 = Novo.
const ANTIGO = [
  ['GEN', 'Genesis'], ['EXO', 'Exodo'], ['LEV', 'Levitico'], ['NUM', 'Numeros'], ['DEU', 'Deuteronomio'],
  ['JOS', 'Josue'], ['JDG', 'Juizes'], ['RUT', 'Rute'], ['1SA', '1 Samuel'], ['2SA', '2 Samuel'],
  ['1KI', '1 Reis'], ['2KI', '2 Reis'], ['1CH', '1 Cronicas'], ['2CH', '2 Cronicas'], ['EZR', 'Esdras'],
  ['NEH', 'Neemias'], ['EST', 'Ester'], ['JOB', 'Jo'], ['PSA', 'Salmos'], ['PRO', 'Proverbios'],
  ['ECC', 'Eclesiastes'], ['SOL', 'Cantares'], ['ISA', 'Isaias'], ['JER', 'Jeremias'], ['LAM', 'Lamentacoes'],
  ['EZE', 'Ezequiel'], ['DAN', 'Daniel'], ['HOS', 'Oseias'], ['JOE', 'Joel'], ['AMO', 'Amos'],
  ['OBA', 'Obadias'], ['JON', 'Jonas'], ['MIC', 'Miqueias'], ['NAH', 'Naum'], ['HAB', 'Habacuque'],
  ['ZEP', 'Sofonias'], ['HAG', 'Ageu'], ['ZEC', 'Zacarias'], ['MAL', 'Malaquias'],
];

const NOVO = [
  ['MAT', 'Mateus'], ['MAR', 'Marcos'], ['LUK', 'Lucas'], ['JOH', 'Joao'], ['ACT', 'Atos'],
  ['ROM', 'Romanos'], ['1CO', '1 Corintios'], ['2CO', '2 Corintios'], ['GAL', 'Galatas'], ['EPH', 'Efesios'],
  ['PHI', 'Filipenses'], ['COL', 'Colossenses'], ['1TH', '1 Tessalonic.'], ['2TH', '2 Tessalonic.'], ['1TI', '1 Timoteo'],
  ['2TI', '2 Timoteo'], ['TIT', 'Tito'], ['PHM', 'Filemom'], ['HEB', 'Hebreus'], ['JAM', 'Tiago'],
  ['1PE', '1 Pedro'], ['2PE', '2 Pedro'], ['1JO', '1 Joao'], ['2JO', '2 Joao'], ['3JO', '3 Joao'],
  ['JUD', 'Judas'], ['REV', 'Apocalipse'],
];

module.exports = [
  ...ANTIGO.map(([codigo, nome]) => ({ codigo, nome, testamento: 1 })),
  ...NOVO.map(([codigo, nome]) => ({ codigo, nome, testamento: 2 })),
];
