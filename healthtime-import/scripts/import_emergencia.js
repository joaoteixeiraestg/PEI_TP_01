const fs = require('fs');
const csv = require('csv-parser');
const { MongoClient } = require('mongodb');

// Configuração
const uri = "mongodb://localhost:27017";
const dbName = "HealthTimeDB";
const filesPath = "../dados/";

async function importEmergencies() {
    const client = new MongoClient(uri);

    try {
        await client.connect();
        console.log("🔌 Ligado ao MongoDB (Urgências)");
        
        const db = client.db(dbName);
        const collection = db.collection('emergency_records');
        const emergencyData = [];
        let rowCount = 0;

        console.log("⏳ A ler o ficheiro gigante... aguarda um pouco.");

        await new Promise((resolve, reject) => {
            fs.createReadStream(filesPath + 'TemposEsperaEmergencia.csv')
                .pipe(csv({ 
                    separator: ',', // Assume vírgula
                    mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim() // Limpa o "lixo" invisível
                }))
                .on('data', (row) => {
                    rowCount++;
                    
                    // Debug da primeira linha para veres os nomes das colunas
                    if (rowCount === 1) {
                        console.log("🔍 Colunas detetadas:", Object.keys(row));
                    }

                    // Verifica se tem ID do hospital
                    if (row.institutionId) {
                        
                        // TRANSFORMAÇÃO: Converter as colunas soltas num Array elegante
                        // Isto facilita imenso as contas no futuro dashboard
                        const triageList = [];
                        
                        // Função auxiliar para evitar repetir código 5 vezes
                        const addColor = (colorName, csvTime, csvLength) => {
                            // Só adiciona se os valores existirem no CSV
                            if (row[csvTime] !== undefined && row[csvLength] !== undefined) {
                                triageList.push({
                                    color: colorName, // "Red", "Orange", etc.
                                    waiting: parseInt(row[csvLength]) || 0,
                                    avg_wait_time: parseInt(row[csvTime]) || 0
                                });
                            }
                        };

                        // Mapear as cores (Do CSV -> Para o nosso Modelo)
                        addColor("Red", "Triage.Red.Time", "Triage.Red.Length");
                        addColor("Orange", "Triage.Orange.Time", "Triage.Orange.Length");
                        addColor("Yellow", "Triage.Yellow.Time", "Triage.Yellow.Length");
                        addColor("Green", "Triage.Green.Time", "Triage.Green.Length");
                        addColor("Blue", "Triage.Blue.Time", "Triage.Blue.Length");

                        emergencyData.push({
                            hospital_id: parseInt(row.institutionId),
                            // Converter Data (String) para Objeto Date REAL
                            submission_date: new Date(row.LastUpdate), 
                            service_type: row["EmergencyType.Code"], // Ex: URGGER
                            status: "Aberta", // Assumimos aberta pois há dados
                            triage_data: triageList // O nosso array estruturado
                        });
                    }
                })
                .on('end', () => resolve())
                .on('error', (error) => reject(error));
        });

        if (emergencyData.length > 0) {
            // Bulk insert para ser rápido
            const result = await collection.insertMany(emergencyData, { ordered: false });
            console.log(`✅ Sucesso! ${result.insertedCount} registos de urgência importados.`);
        } else {
            console.log("⚠️ AVISO: Nada inserido. Verifica os nomes das colunas no log acima.");
        }

    } catch (err) {
        console.error("❌ Erro:", err);
    } finally {
        await client.close();
    }
}

importEmergencies();