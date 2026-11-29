import os
import shutil
from pathlib import Path
from uuid import uuid4

import chromadb
from langchain_community.vectorstores import Chroma


def init_vector_store(chunks, embedding_model, persist_directory=None, collection_name='repo_collection'):
    texts = [chunk.page_content for chunk in chunks]
    metadatas = [chunk.metadata | {"chunk_id": i} for i, chunk in enumerate(chunks)]

    if persist_directory is None:
        persist_directory = os.path.join(os.getcwd(), 'repo_ChromaDB')

    persist_path = Path(persist_directory).expanduser().resolve()
    persist_path.mkdir(parents=True, exist_ok=True)

    # Clean up old collections programmatically using Chroma API instead of deleting database files on disk
    try:
        client = chromadb.PersistentClient(path=str(persist_path))
        for col in client.list_collections():
            try:
                client.delete_collection(col.name)
            except Exception:
                pass
        client.close()
    except Exception:
        pass

    effective_collection_name = f"{collection_name}_{uuid4().hex[:8]}"

    vector_db = Chroma(
        collection_name=effective_collection_name,
        embedding_function=embedding_model,
        persist_directory=str(persist_path),
    )

    if texts:
        batch_size = 128
        for start in range(0, len(texts), batch_size):
            end = start + batch_size
            vector_db.add_texts(texts=texts[start:end], metadatas=metadatas[start:end])

    return vector_db