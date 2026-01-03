const fs = require('fs');
const csv = require('csv-parser');
const { MongoClient } = require('mongodb');

// Configuração
const uri = "mongodb://localhost:27017";
const dbName = "HealthTimeDB";
const filesPath = "../dados/";

async function importServices() {
    const client = new MongoClient(uri);

    try {
        await client.connect();
        console.log("🔌 Ligado ao MongoDB (Serviços)");
        
        const db = client.db(dbName);
        const collection = db.collection('services');
        const servicesData = [];
        let rowCount = 0;

        await new Promise((resolve, reject) => {
            fs.createReadStream(filesPath + 'Servicos.csv')
                .pipe(csv({ 
                    separator: ',',
                    // ESTA É A MAGIA: Limpa caracteres invisíveis (BOM) e espaços dos nomes das colunas
                    mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim()
                })) 
                .on('data', (row) => {
                    rowCount++;
                    
                    // Debug da primeira linha (só para confirmar)
                    if (rowCount === 1) {
                        console.log("🔍 Cabeçalhos limpos:", Object.keys(row));
                    }

                    if (row.ServiceKey) {
                        const id = parseInt(row.ServiceKey);

                        // Tradução Appointment/Surgery
                        let tipoPortugues = "Desconhecido";
                        if (row.TypeDescription === 'Appointment') tipoPortugues = "Consulta";
                        else if (row.TypeDescription === 'Surgery') tipoPortugues = "Cirurgia";

                        if (!isNaN(id)) {
                            servicesData.push({
                                _id: id, 
                                specialty: row.Speciality, 
                                type_original: row.TypeDescription, 
                                type: tipoPortugues, 
                                priority_desc: row.PriorityDescription 
                            });
                        }
                    }
                })
                .on('end', () => resolve())
                .on('error', (error) => reject(error));
        });

        if (servicesData.length > 0) {
            const result = await collection.insertMany(servicesData, { ordered: false });
            console.log(`✅ Sucesso! ${result.insertedCount} serviços inseridos.`);
        } else {
            console.log("⚠️ AVISO: Continua sem inserir. O problema pode ser o nome da coluna ServiceKey.");
        }

    } catch (err) {
        if (err.code === 11000) {
            console.log("ℹ️ Alguns serviços já existiam (duplicados ignorados).");
        } else {
            console.error("❌ Erro:", err);
        }
    } finally {
        await client.close();
    }
}

importServices();