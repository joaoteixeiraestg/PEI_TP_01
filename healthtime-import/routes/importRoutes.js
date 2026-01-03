const express = require('express');
const router = express.Router();
const multer = require('multer');
const importController = require('../controllers/importController');

const upload = multer({ dest: 'uploads/' });

router.post('/urgencia', upload.single('xmlfile'), importController.importUrgencia);
router.post('/consultas', upload.single('xmlfile'), importController.importConsultas);
router.post('/cirurgias', upload.single('xmlfile'), importController.importCirurgias);

module.exports = router;