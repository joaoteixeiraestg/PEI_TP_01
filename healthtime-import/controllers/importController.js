const fs = require('fs');
const xml2js = require('xml2js');
const { MongoClient } = require('mongodb');
const { uri, dbName } = require('../config/db');
const { ensureArray } = require('../utils/xmlHelper');

const parser = new xml2js.Parser({ explicitArray: false });

// --- LÓGICA DE URGÊNCIA ---
exports.importUrgencia = async (req, res) => {
    if (!req.file) return res.status(400).send("Erro: Falta ficheiro.");
    const client = new MongoClient(uri);
    try {
        const xmlContent = fs.readFileSync(req.file.path);
        const result = await parser.parseStringPromise(xmlContent);
        const root = result.EmergencyReport;
        const servicesList = ensureArray(root.Services.Service);

        const records = servicesList.map(svc => ({
            hospital_id: parseInt(root.Header.HospitalId),
            submission_date: new Date(root.Header.SubmissionTime),
            service_type: svc.Type.$.code,
            status: svc.Status,
            triage_data: ensureArray(svc.Triage.Level).map(level => ({
                color: level.$.color,
                waiting: parseInt(level.WaitingCount),
                observing: parseInt(level.UnderObservationCount),
                avg_wait_time: parseInt(level.AverageWaitTimeMinutes)
            }))
        }));

        await client.connect();
        await client.db(dbName).collection('emergency_records').insertMany(records);
        fs.unlinkSync(req.file.path);
        res.status(200).json({ message: "Urgencia recebida com sucesso." });
    } catch (error) {
        res.status(500).send(error.message);
    } finally { await client.close(); }
};

// --- LÓGICA DE CONSULTAS ---
exports.importConsultas = async (req, res) => {
    if (!req.file) return res.status(400).send("Erro: Falta ficheiro.");
    const client = new MongoClient(uri);
    try {
        const xmlContent = fs.readFileSync(req.file.path);
        const result = await parser.parseStringPromise(xmlContent);
        const root = result.ConsultationReport;
        const specialties = ensureArray(root.Specialties.SpecialtyEntry);

        const recordsToInsert = specialties.map(spec => ({
            hospital_id: parseInt(root.Header.HospitalId),
            specialty_name: spec.Name,
            target_population: spec.TargetPopulation,
            reference_period: { year: parseInt(root.Header.ReferencePeriod.Year), month: root.Header.ReferencePeriod.Month },
            submission_date: new Date(root.Header.SubmissionDate),
            wait_list: {
                general: parseInt(spec.WaitListCounts.General),
                non_oncological: parseInt(spec.WaitListCounts.NonOncological),
                oncological: parseInt(spec.WaitListCounts.Oncological)
            },
            avg_wait_days: {
                normal: parseFloat(spec.AverageWaitTimeDays.Normal),
                priority: parseFloat(spec.AverageWaitTimeDays.Priority),
                very_priority: parseFloat(spec.AverageWaitTimeDays.VeryPriority)
            }
        }));

        await client.connect();
        await client.db(dbName).collection('consultation_records').insertMany(recordsToInsert);
        fs.unlinkSync(req.file.path);
        res.status(200).json({ message: "Consultas recebidas com sucesso." });
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};

// --- LÓGICA DE CIRURGIAS ---
exports.importCirurgias = async (req, res) => {
    if (!req.file) return res.status(400).send("Erro: Falta ficheiro.");
    const client = new MongoClient(uri);
    try {
        const xmlContent = fs.readFileSync(req.file.path);
        const result = await parser.parseStringPromise(xmlContent);
        const root = result.SurgeryReport;
        const surgeries = ensureArray(root.Surgeries.SurgeryEntry);

        const recordsToInsert = surgeries.map(surg => ({
            hospital_id: parseInt(root.Header.HospitalId),
            specialty_name: surg.SpecialtyName,
            reference_period: { year: parseInt(root.Header.ReferencePeriod.Year), month: root.Header.ReferencePeriod.Month },
            submission_date: new Date(root.Header.SubmissionDate),
            wait_list: {
                general: parseInt(surg.WaitListCounts.General),
                non_oncological: parseInt(surg.WaitListCounts.NonOncological),
                oncological: parseInt(surg.WaitListCounts.Oncological)
            },
            avg_wait_days: {
                general: parseFloat(surg.AverageWaitTimeDays.General),
                oncological: parseFloat(surg.AverageWaitTimeDays.Oncological)
            }
        }));

        await client.connect();
        await client.db(dbName).collection('surgery_records').insertMany(recordsToInsert);
        fs.unlinkSync(req.file.path);
        res.status(200).json({ message: "Cirurgias recebidas com sucesso." });
    } catch (error) { res.status(500).send(error.message); } finally { await client.close(); }
};