const fs = require('fs');
const csv = require('csv-parser');
const { MongoClient } = require('mongodb');

// Configuração
const uri = "mongodb://localhost:27017"; 
const dbName = "HealthTimeDB";
const filesPath = "../dados/"; 

async function importHospitals() {
    const client = new MongoClient(uri);

    try {
        await client.connect();
        console.log("🔌 Ligado ao MongoDB");
        
        const db = client.db(dbName);
        const collection = db.collection('hospitals');
        const hospitalsData = [];
        let rowCount = 0;

        await new Promise((resolve, reject) => {
            fs.createReadStream(filesPath + 'Hospitais.csv')
                // CORREÇÃO 1: Separador é Vírgula
                .pipe(csv({ separator: ',' })) 
                .on('data', (row) => {
                    rowCount++;

                    // CORREÇÃO 2: Usamos os nomes REAIS das colunas que vimos no log
                    // HospitalID em vez de institutionId
                    // NUTSIIDescription em vez de Region
                    
                    if (row.HospitalID && row.Latitude && row.Longitude) {
                        
                        const id = parseInt(row.HospitalID);
                        
                        // Garante que é número (substitui vírgula por ponto se houver)
                        // Ex: Transforma "38.765" em 38.765 (float)
                        const latString = row.Latitude.toString().replace(',', '.');
                        const lonString = row.Longitude.toString().replace(',', '.');
                        
                        const lat = parseFloat(latString); 
                        const lon = parseFloat(lonString);

                        if (!isNaN(id) && !isNaN(lat) && !isNaN(lon)) {
                            hospitalsData.push({
                                _id: id,
                                name: row.HospitalName,
                                region: row.NUTSIIDescription, // Nome real da coluna no CSV
                                address: {
                                    street: row.Address,
                                    city: row.District, // Usamos o Distrito como cidade principal
                                    // O código postal está misturado na morada, ignoramos por agora
                                },
                                contacts: {
                                    phone: row.PhoneNum, // Nome real: PhoneNum
                                    email: row.Email
                                },
                                location: {
                                    type: "Point",
                                    coordinates: [lon, lat] // [Longitude, Latitude]
                                }
                            });
                        }
                    }
                })
                .on('end', () => resolve())
                .on('error', (error) => reject(error));
        });

        if (hospitalsData.length > 0) {
            // ordered: false permite continuar mesmo se houver IDs duplicados
            const result = await collection.insertMany(hospitalsData, { ordered: false }); 
            console.log(`✅ Sucesso! ${result.insertedCount} hospitais inseridos.`);
        } else {
            console.log("⚠️ AVISO: Nenhum dado inserido. Verifica se o ficheiro não está vazio.");
        }

    } catch (err) {
        if (err.code === 11000) {
             console.log("ℹ️ Alguns hospitais já existiam (duplicados ignorados).");
        } else {
             console.error("❌ Erro:", err);
        }
    } finally {
        await client.close();
    }
}

importHospitals();