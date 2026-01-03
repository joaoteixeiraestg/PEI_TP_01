const { MongoClient } = require('mongodb');
const { uri, dbName } = require('../config/db');

// 1. TOP 10 HOSPITAIS
exports.getTop10 = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        const pipeline = [
            { $match: { $or: [{ service_type: "URGPED" }, { service_type: "PED" }, { service_type: "2" }, { service_type: /pediatria/i }, { service_type: /pediátrica/i }, { service_type: /pediatrica/i }] } },
            { $unwind: "$triage_data" },
            { $group: { _id: "$hospital_id", media_minutos: { $avg: "$triage_data.avg_wait_time" } } },
            { $lookup: { from: "hospitals", localField: "_id", foreignField: "_id", as: "hospital_info" } },
            { $unwind: "$hospital_info" },
            { $sort: { media_minutos: 1 } },
            { $limit: 10 },
            { $project: { _id: 0, hospital: "$hospital_info.name", regiao: "$hospital_info.region", contacto: "$hospital_info.telephone", tempo_medio: { $round: ["$media_minutos", 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 2. PICOS DE AFLUÊNCIA
exports.getPicosAfluencia = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        const dataInicio = req.query.inicio ? new Date(req.query.inicio) : new Date("2025-02-16T00:00:00Z");
        const dataFim = req.query.fim ? new Date(req.query.fim) : new Date("2025-02-16T23:59:59Z");
        const pipeline = [
            { $match: { submission_date: { $gte: dataInicio, $lte: dataFim } } },
            { $project: { hora: { $hour: "$submission_date" }, minutos: { $minute: "$submission_date" }, tempo_espera: { $ifNull: ["$waiting_time", "$waiting_time_minutes", 0] } } },
            { $project: { intervalo: { $concat: [{ $toString: "$hora" }, ":", { $cond: [{ $lt: ["$minutos", 15] }, "00", { $cond: [{ $lt: ["$minutos", 30] }, "15", { $cond: [{ $lt: ["$minutos", 45] }, "30", "45"] }] }] }] }, tempo_espera: 1 } },
            { $group: { _id: "$intervalo", tempo_medio: { $avg: "$tempo_espera" }, total_pacientes: { $sum: 1 } } },
            { $sort: { tempo_medio: -1 } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json({ evolucao_completa: results.sort((a,b) => a._id.localeCompare(b._id)), top_3_picos: results.slice(0, 3) });
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 3. MÉDIA POR TRIAGEM
exports.getTriagem = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        const pipeline = [
            { $unwind: "$triage_data" },
            { $group: { _id: { tipo: "$service_type", cor: "$triage_data.color" }, media_pessoas_espera: { $avg: "$triage_data.waiting" } } },
            { $project: { _id: 0, tipologia: "$_id.tipo", categoria: { $switch: { branches: [{ case: { $eq: ["$_id.cor", "Red"] }, then: "Emergente" }, { case: { $eq: ["$_id.cor", "Orange"] }, then: "Muito Urgente" }, { case: { $eq: ["$_id.cor", "Yellow"] }, then: "Urgente" }, { case: { $eq: ["$_id.cor", "Green"] }, then: "Pouco Urgente" }, { case: { $eq: ["$_id.cor", "Blue"] }, then: "Nao Urgente" }], default: "Outro" } }, media_utentes_espera: { $round: ["$media_pessoas_espera", 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 4. PERCENTAGENS POR CATEGORIA E TURNO (VERSÃO ROBUSTA)
// 4. PERCENTAGENS POR CATEGORIA E TURNO (VERSÃO BLINDADA)
exports.getPercentagens = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        console.log("[DEBUG] A executar rota de percentagens..."); // Para confirmares que o código mudou
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        
        const pipeline = [
            { $project: { hospital_id: 1, triage_data: 1, hora: { $hour: "$submission_date" } } },
            { 
                $addFields: { 
                    turno: { 
                        $switch: { 
                            branches: [
                                { case: { $and: [{ $gte: ["$hora", 8] }, { $lt: ["$hora", 16] }] }, then: "Manha (08h-16h)" }, 
                                { case: { $and: [{ $gte: ["$hora", 16] }, { $lt: ["$hora", 24] }] }, then: "Tarde (16h-00h)" }
                            ], 
                            default: "Noite (00h-08h)" 
                        } 
                    } 
                } 
            },
            { $unwind: "$triage_data" },
            { 
                $group: { 
                    _id: { h: "$hospital_id", t: "$turno", c: "$triage_data.color" }, 
                    qtd: { $sum: "$triage_data.waiting" } 
                } 
            },
            { 
                $group: { 
                    _id: { h: "$_id.h", t: "$_id.t" }, 
                    detalhes: { $push: { cat: "$_id.c", n: "$qtd" } }, 
                    total_turno: { $sum: "$qtd" } 
                } 
            },
            // FILTRO 1: Remove logo turnos vazios
            { $match: { total_turno: { $gt: 0 } } },
            { $lookup: { from: "hospitals", localField: "_id.h", foreignField: "_id", as: "h" } },
            { $unwind: "$h" },
            { $unwind: "$detalhes" },
            { 
                $project: { 
                    _id: 0, 
                    hospital: "$h.name", 
                    periodo: "$_id.t", 
                    categoria: "$detalhes.cat", 
                    percentagem: { 
                        $round: [
                            { 
                                $multiply: [
                                    { 
                                        $divide: [
                                            "$detalhes.n", 
                                            // PROTEÇÃO FINAL: Se o total_turno for 0, usa 1 para não dar erro
                                            { $cond: [{ $eq: ["$total_turno", 0] }, 1, "$total_turno"] } 
                                        ] 
                                    }, 
                                    100
                                ] 
                            }, 
                            1
                        ] 
                    } 
                } 
            },
            { $sort: { hospital: 1, percentagem: -1 } }
        ];

        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);

    } catch (error) { 
        res.status(500).send("Erro na BD: " + error.message); 
    } finally { 
        await client.close(); 
    }
};

// 5. PEDIATRIA REGIONAL
exports.getPediatriaRegional = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        const pipeline = [
            { $match: { $or: [{ service_type: "URGPED" }, { service_type: "PED" }, { service_type: "2" }] } },
            { $unwind: "$triage_data" },
            { $lookup: { from: "hospitals", localField: "hospital_id", foreignField: "_id", as: "hosp" } },
            { $unwind: "$hosp" },
            { $group: { _id: "$hosp.region", media_espera: { $avg: "$triage_data.avg_wait_time" } } },
            { $project: { _id: 0, regiao: "$_id", tempo_medio: { $round: ["$media_espera", 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 6. DIFERENÇA ONCOLOGIA
exports.getDiferencaOncologia = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('consultation_records');
        const espec = req.query.especialidade || "Cardiologia";
        const pipeline = [
            { $match: { specialty_name: { $regex: espec, $options: 'i' } } },
            { $group: { _id: "$hospital_id", normal: { $avg: "$avg_wait_days.normal" }, onco: { $avg: "$avg_wait_days.very_priority" } } },
            { $project: { hospital_id: "$_id", normal: 1, onco: 1, diferenca: { $round: [{ $subtract: ["$normal", "$onco"] }, 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 7. CIRURGIA ONCOLOGIA
exports.getWaitTimeCirurgia = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('surgery_records');
        const pipeline = [
            { $group: { _id: "$specialty_name", media_geral: { $avg: "$avg_wait_days.general" }, media_onco: { $avg: "$avg_wait_days.oncological" } } },
            { $project: { especialidade: "$_id", tempo_geral: { $round: ["$media_geral", 1] }, tempo_onco: { $round: ["$media_onco", 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 8. DISCREPÂNCIA
exports.getDiscrepancia = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db(dbName);
        const consultas = await db.collection('consultation_records').find().toArray();
        const cirurgias = await db.collection('surgery_records').find().toArray();
        const relatorio = consultas.map(c => {
            const cir = cirurgias.find(x => x.hospital_id === c.hospital_id && x.specialty_name === c.specialty_name);
            if (cir) return { hospital: c.hospital_id, especialidade: c.specialty_name, disc: (cir.avg_wait_days.general - c.avg_wait_days.normal).toFixed(1) };
            return null;
        }).filter(x => x !== null);
        res.json(relatorio);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 9. ESPERA OBSERVAÇÃO
exports.getEsperaObservacao = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('emergency_records');
        const pipeline = [
            { $unwind: "$triage_data" },
            { $group: { _id: { t: "$service_type", c: "$triage_data.color" }, media: { $avg: "$triage_data.avg_wait_time" } } },
            { $project: { tipologia: "$_id.t", triagem: "$_id.c", media: { $round: ["$media", 1] } } }
        ];
        const results = await collection.aggregate(pipeline).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// 10. LISTA HOSPITAIS
exports.getHospitais = async (req, res) => {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const collection = client.db(dbName).collection('hospitals');
        const results = await collection.find({}, { projection: { name: 1, region: 1 } }).toArray();
        res.json(results);
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};