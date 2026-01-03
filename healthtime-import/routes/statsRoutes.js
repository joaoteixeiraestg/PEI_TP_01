const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');

// 1. Top 10 Hospitais (Pediatria)
router.get('/top10', statsController.getTop10);

// 2. Evolução Temporal e Picos de Afluência (15 em 15 min)
router.get('/picos-afluencia', statsController.getPicosAfluencia);

// 3. Média de utentes em espera por Tipologia e Categoria
router.get('/triagem', statsController.getTriagem);

// 4. Percentagem por Categoria de Triagem e Turno
router.get('/percentagens', statsController.getPercentagens);

// 5. Tempo médio de triagem pediátrica por Região
router.get('/pediatria-regional', statsController.getPediatriaRegional);

// 6. Diferença tempos Oncologia vs Não-Oncologia
router.get('/diferenca-oncologia', statsController.getDiferencaOncologia);

// 7. Tempo médio de espera para Cirurgia (Geral vs Onco)
router.get('/cirurgia-oncologia', statsController.getWaitTimeCirurgia);

// 8. Discrepância entre Consultas e Cirurgias por Hospital
router.get('/discrepancia-consulta-cirurgia', statsController.getDiscrepancia);

// 9. Média para 1ª Observação Médica por Categoria
router.get('/espera-observacao', statsController.getEsperaObservacao);

// 10. Rota Auxiliar: Lista de todos os Hospitais
router.get('/hospitais', statsController.getHospitais);

module.exports = router;