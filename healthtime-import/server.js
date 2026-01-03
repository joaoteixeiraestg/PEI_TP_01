// HEALTHTIME API - Ponto de Entrada (Entry Point)
const express = require('express');
const cors = require('cors');

// 1. IMPORTAR AS ROTAS (As "gavetas" que organizámos)
const importRoutes = require('./routes/importRoutes');
const statsRoutes = require('./routes/statsRoutes');

const app = express();
const port = 3000;

// 2. MIDDLEWARES GLOBAIS
app.use(cors());              // Permite que o Dashboard aceda à API
app.use(express.json());      // Permite que a API entenda dados em formato JSON

// 3. LIGAÇÃO DOS MÓDULOS DE ROTAS
// Todas as rotas de submissão XML começam com /api (ex: /api/urgencia)
app.use('/api', importRoutes);

// Todas as rotas de relatórios começam com /api/relatorios (ex: /api/relatorios/top10)
app.use('/api/relatorios', statsRoutes);

// 4. ARRANQUE DO SERVIDOR
app.listen(port, () => {
    console.log(`
    🚀 ==========================================
    🚀 HealthTime API Modularizada e Online!
    🚀 Porta: ${port}
    🚀 Endereços Disponíveis:
    🚀 - POST: http://localhost:${port}/api/urgencia
    🚀 - GET:  http://localhost:${port}/api/relatorios/top10
    🚀 - GET:  http://localhost:${port}/api/relatorios/hospitais
    🚀 - GET:  http://localhost:${port}/api/relatorios/picos-afluencia
    🚀 - GET:  http://localhost:${port}/api/relatorios/triagem
    🚀 - GET:  http://localhost:${port}/api/relatorios/percentagens
    🚀 - GET:  http://localhost:${port}/api/relatorios/pediatria-regional
    🚀 - GET:  http://localhost:${port}/api/relatorios/diferenca-oncologia?especialidade=Cardiologia
    🚀 - GET:  http://localhost:${port}/api/relatorios/cirurgia-oncologia
    🚀 - GET:  http://localhost:${port}/api/relatorios/discrepancia-consulta-cirurgia
    🚀 - GET:  http://localhost:${port}/api/relatorios/espera-observacao
    🚀 ==========================================
    `);
});