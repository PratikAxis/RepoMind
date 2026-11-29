from functools import lru_cache
from langchain_community.embeddings.fastembed import FastEmbedEmbeddings


@lru_cache(maxsize=1)
def get_embedding_model():
    return FastEmbedEmbeddings(model_name="minishlab/potion-base-8M")
