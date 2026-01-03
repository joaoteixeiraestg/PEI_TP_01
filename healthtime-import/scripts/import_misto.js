const fs = require('fs');
const csv = require('csv-parser');
const { MongoClient } = require('mongodb');
// Importar a configuração centralizada
const { uri, dbName } = require('../config/db');

// CAMINHO CORRIGIDO: Recua duas pastas para chegar a TP_PEI/dados/
const filesPath = "../../dados/";

async function importMixedData() {
    const client = new MongoClient(uri);

    try {
        await client.connect();
        console.log("🔌 Ligado ao MongoDB");
        const db = client.db(dbName);

        // 1. CARREGAR O "DICIONÁRIO" DE SERVIÇOS
        console.log("📖 A carregar catálogo de serviços...");
        const servicesCollection = db.collection('services');
        const allServices = await servicesCollection.find({}).toArray();

        const serviceMap = new Map();
        const serviceNames = new Map(); 
        
        allServices.forEach(svc => {
            // Usamos o campo 'type' (Consulta/Cirurgia) e 'specialty' definidos no import_servicos
            serviceMap.set(svc._id, svc.type || svc.TypeDescription); 
            serviceNames.set(svc._id, svc.specialty || svc.Speciality);
        });
        
        console.log(`✅ Catálogo carregado: ${serviceMap.size} serviços conhecidos.`);

        const consultationsList = [];
        const surgeriesList = [];
        let rowCount = 0;

        console.log("⏳ A processar o ficheiro misto...");
        
        await new Promise((resolve, reject) => {
            const fullPath = filesPath + 'TemposEsperaConsultaCirurgia.csv';
            
            // Verificar se o ficheiro existe antes de tentar abrir
            if (!fs.existsSync(fullPath)) {
                return reject(new Error(`Ficheiro não encontrado em: ${fullPath}`));
            }

            fs.createReadStream(fullPath)
                .pipe(csv({ 
                    separator: ',', 
                    mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim()
                }))
                .on('data', (row) => {
                    rowCount++;
                    
                    if (rowCount === 1) console.log("🔍 Colunas detetadas:", Object.keys(row));

                    // Tenta apanhar o ID do serviço (ServiceKey é o nome correto no teu CSV)
                    const serviceId = parseInt(row.ServiceKey || row.ServiceSK);

                    if (serviceId && serviceMap.has(serviceId)) {
                        const tipoServico = serviceMap.get(serviceId);
                        const nomeEspecialidade = serviceNames.get(serviceId);
                        
                        const baseRecord = {
                            hospital_name: row.HospitalName,
                            specialty_name: nomeEspecialidade,
                            reference_period: {
                                month: row.MonthPortuguese,
                                year: parseInt(row.Year)
                            },
                            submission_date: new Date(),
                        };

                        // Conversão do tempo (tratar vírgula como ponto)
                        const tempoMedio = parseFloat(row.AverageWaitingTime_Speciality_Priority_Institution.replace(',', '.')) || 0;

                        if (tipoServico === 'Consulta' || tipoServico === 'Consultas') {
                            consultationsList.push({
                                ...baseRecord,
                                target_population: "Geral",
                                wait_list: { general: parseInt(row.NumberOfPeople) || 0, non_oncological: 0, oncological: 0 },
                                avg_wait_days: { normal: tempoMedio, priority: 0, very_priority: 0 }
                            });
                        } else if (tipoServico === 'Cirurgia' || tipoServico === 'Cirurgias') {
                            surgeriesList.push({
                                ...baseRecord,
                                wait_list: { general: parseInt(row.NumberOfPeople) || 0, non_oncological: 0, oncological: 0 },
                                avg_wait_days: { general: tempoMedio, oncological: 0 }
                            });
                        }
                    }
                })
                .on('end', () => resolve())
                .on('error', (error) => reject(error));
        });

        // 4. GUARDAR NA BASE DE DADOS
        if (consultationsList.length > 0) {
            await db.collection('consultation_records').insertMany(consultationsList);
            console.log(`✅ Consultas importadas: ${consultationsList.length}`);
        }

        if (surgeriesList.length > 0) {
            await db.collection('surgery_records').insertMany(surgeriesList);
            console.log(`✅ Cirurgias importadas: ${surgeriesList.length}`);
        }

        if (consultationsList.length === 0 && surgeriesList.length === 0) {
            console.log("⚠️ AVISO: Nada foi inserido. Verifica se o catálogo de serviços tem dados.");
        }

    } catch (err) {
        console.error("❌ Erro fatal:", err.message);
    } finally {
        await client.close();
    }
}

importMixedData();