require('dotenv').config({
  path: require('path').resolve(__dirname, '../../.env'),
  quiet: true,
});
const jwt = require('jsonwebtoken');

const rol = process.argv[2] || 'comercial';
const id = process.argv[3] || 'USR-001';

console.log(jwt.sign({ id, rol }, process.env.JWT_SECRET, { expiresIn: '8h' }));