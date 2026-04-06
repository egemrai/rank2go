import { elasticSearchClient } from "../client"

export async function ensureListingsIndex() {
  const index = "users"
  const exists = await elasticSearchClient.indices.exists({ index })
  if (exists) return

  await elasticSearchClient.indices.create({
    index,
    mappings: {
      properties: {
        
        username: {  //multi field, text -> search ve keyword -> filter için
          type: "text",
          fields: {
            keyword: { type: "keyword" }
          }
        },
        email: { type: "keyword" },
        online: { type: "boolean"},
        lastOnline: { type: "date" },
        role: { type: "keyword" },

        
        createdAt: { type: "date" },
        updatedAt: { type: "date" }
        
      },
    },
  })
}