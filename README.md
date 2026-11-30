# Sistema de Otimização de Mix GLP

Sistema Full Stack de apoio à decisão baseado em **Cálculo Diferencial** para otimização de margem e logística em distribuidoras regionais de Gás Liquefeito de Petróleo (GLP).

O sistema calcula o **mix ótimo de vendas** (**x*** para venda direta e **Q - x*** para revenda) utilizando critérios de primeira e segunda derivadas (**L'(x) = 0** e **L''(x) < 0**), equilibrando o ganho de margem unitária contra a penalidade logística de entrega fracionada (**k · x²**).

## Requisitos do Sistema

* **Python 3.10** ou superior (com `pip`).
* **Node.js 18** ou superior (com `npm`).

## Como executar

1. **Clone o repositório:**
   ```bash
   git clone <url-do-repositorio>
   cd sistema_otimizacao_glp
   ```
2. **Crie e ative um ambiente virtual (recomendado):**
   ```bash
   # Windows
   python -m venv .venv
   .venv\Scripts\activate

   # Linux / macOS
   python3 -m venv .venv
   source .venv/bin/activate
   ``` 
3. **Instale as dependências do Back-end:**
   ```bash
   pip install -r requirements.txt
   ```
4. **Inicie o Back-end (API FastAPI):**
   ```bash
   uvicorn main:app --reload
   ```
   *A API estará disponível em `http://127.0.0.1:8000`*

5. **Em outro Terminal, configure e inicie o Front-end React:**
   ```bash
   cd frontend_glp
   npm install
   npm run dev
   ```
*Acesse a aplicação no navegador em `http://localhost:5173`.*

## Exemplos de Uso, Reprodução com SymPy e Dados CSV

* **Cenário Base Real (Pré-carregado):** Ao abrir a aplicação (`http://localhost:5173`), os parâmetros reais já vêm preenchidos (Q = 30.000, CMV = R$ 84,00, Preço B2C = R$ 108,00, Preço B2B = R$ 100,00, Despesa Variável = R$ 10,00, k = 0,00025, Custo Fixo = R$ 191.437,50 e Venda Direta Atual = 1.500 un). Ao clicar em **Calcular Solução Ótima**, o motor SymPy encontra o máximo global em **x* = 16.000 un (53,3% B2C)**, elevando o lucro mensal de **R$ 0,00** para **R$ 52.562,50**.

* **Reprodução de Experimentos com `SymPy`:** Altere qualquer parâmetro no formulário superior (por exemplo, simular alta do frete alterando k para `0.00040`) e clique em **Calcular Solução Ótima**. Acesse a aba **"Como a Solução foi Escolhida"** para inspecionar as expressões simbólicas de L(x), L'(x) e L''(x) renderizadas em LaTeX.
  
* **Exportação e Importação de Dados (CSV):** Na aba **"Histórico e Exportação CSV"**, clique em **Exportar CSV** para baixar todas as simulações salvas no SQLite (`experimentos_otimizacao_glp.csv`) ou utilize **Selecionar CSV** para importar um arquivo externo de teste.


## Tecnologias utilizadas

| Nome | Tipo | Descrição |
| --- | --- | --- |
| **Python** | Linguagem | Linguagem principal utilizada no desenvolvimento do back-end, motor matemático e front-end |
| **SymPy** | Biblioteca Matemática | Biblioteca de computação simbólica responsável pelo cálculo das derivadas (1ª e 2ª), pontos críticos e geração de expressões LaTeX |
| **FastAPI** | Framework Back-end | Framework web para construção da API REST e validação de regras de negócio |
| **Pydantic** | Validação de Dados | Validação rigorosa de tipos e restrições de domínio nas requisições enviadas à API |
| **Uvicorn** | Servidor ASGI | Servidor web assíncrono utilizado para executar a aplicação FastAPI localmente |
| **SQLite** | Banco de Dados | Banco de dados relacional leve em arquivo para persistência e consulta do histórico de simulações |
| **React (Vite)** | Framework Front-end | Biblioteca JavaScript moderna para construção da interface web reativa e modular |
| **Tailwind CSS** | Framework CSS | Estilização utilitária para layout responsivo e estética limpa da aplicação |
| **Chart.js** | Biblioteca Gráfica | Biblioteca utilizada para plotar a curva de lucro L(x) e destacar o ponto ótimo e o cenário atual |
| **KaTeX** | Renderizador Matemático | Exibição tipográfica das equações simbólicas em LaTeX na interface web |




## Estrutura de arquivos

```
sistema_otimizacao_glp/
├── __pycache__/
├── .venv/
├── frontend_glp/              # Aplicação Front-end (React + Vite + Tailwind CSS)
│   ├── node_modules/
│   ├── public/                  
│   ├── src/                     
│   │   └── App.jsx            # Código-fonte da interface            
│   ├── package.json             
│   ├── package-lock.json        
│   └── vite.config.js         # Configuração do servidor e build Vite 
├── .gitignore
├── LICENSE
├── main.py                    # Back-end: API FastAPI + Motor SymPy + SQLite + Logs
├── README.md
├── requirements.txt           # Dependências do back-end
├── simulacoes_glp.db          # Banco SQLite gerado automaticamente
└── sistema_otimizacao.log     # Logs de execução e validação

```
*Nota: Os arquivos `simulacoes_glp.db` e `sistema_otimizacao.log` são gerados automaticamente na primeira execução.*

## Estrutura do Banco de Dados
O sistema utiliza **SQLite** com a tabela `simulacoes` para persistir o histórico de decisões.

```
## Estrutura do Banco de Dados

O sistema utiliza **SQLite** com a tabela `simulacoes` para persistir o histórico de decisões:

| Coluna | Tipo | Descrição |
| --- | --- | --- |
| id | INTEGER (PK) | Identificador único autoincremental da simulação. |
| data_hora | TEXT | Timestamp da execução (AAAA-MM-DD HH:MM:SS). |
| volume_total | REAL | Cota mensal total de botijões (Q). |
| cmv | REAL | Custo da Mercadoria Vendida (R$). |
| preco_direto | REAL | Preço médio praticado ao consumidor final B2C (R$). |
| preco_revenda | REAL | Preço médio praticado para revendedores B2B (R$). |
| despesa_var | REAL | Despesa operacional variável por unidade (R$). |
| fator_logistico | REAL | Coeficiente quadrático de penalidade logística (k). |
| custo_fixo | REAL | Custo fixo mensal da operação (R$). |
| x_atual | REAL | Volume atual de venda direta informado pelo usuário. |
| lucro_atual | REAL | Lucro líquido calculado para o cenário atual (R$). |
| x_otimo | REAL | Volume ótimo de venda direta calculado pelo SymPy. |
| lucro_maximo | REAL | Lucro líquido máximo atingido no ponto ótimo (R$). |
| classificacao | TEXT | Resultado do teste da segunda derivada (concavidade). |


```


## Equipe

- Júlia Labad Jatene

## Licença

Este projeto está licenciado sob os termos da **Licença MIT**. 

