# 🏍️ Corre do Dia — app do motoboy

App simples para o motoboy (iFood, 99Food, grupos da cidade, particular e fixo do dia) controlar o dia de trabalho e ver o **lucro líquido** no final.

## ✅ O que já faz (versão inicial)

| Função | Como funciona |
|---|---|
| ⏻ **Ligar / Desligar** | Liga às 7h, o relógio conta até você desligar. Se fechar o app sem querer, o turno continua ao abrir de novo. |
| 🟢 / 🟡 **Disponível / Pausa** | Separa o tempo rodando do tempo parado (almoço, descanso). |
| 🛣️ **Km automático** | Usa o GPS do celular (o mesmo do Google Maps) do momento que liga até desligar. Filtra sinal fraco, tremida parado e saltos impossíveis. |
| ➕ **Ganhos** | 🍔 iFood · 🟡 99Food · 📱 Grupo · 🤝 Particular · 📌 Fixo do dia · 💵 Gorjeta — com valores rápidos de 1 toque. |
| ➖ **Gastos** | ⛽ Gasolina · 🍱 Marmita · 🥤 Bebida · 🔧 Manutenção · 📶 Celular · 📦 Outros |
| ⛽ **Combustível** | Se não lançar abastecimento, calcula pelo km: `km ÷ km/l da moto × preço da gasolina`. |
| 🏁 **Resumo do dia** | Ao desligar: lucro líquido, meta 🎯, R$/hora, R$/km, média por entrega, ganhos por plataforma e gastos. Dá pra compartilhar no WhatsApp. |
| 📅 **Histórico** | Todos os dias fechados + total dos últimos 7 dias. |
| 💾 **Backup** | Exporta/importa os dados e gera planilha CSV (abre no Excel/Google Planilhas). |
| 📴 **Offline** | Funciona sem internet depois da primeira abertura. Instalável na tela inicial. |

## 📱 Como usar no celular

O GPS do navegador só funciona em site **https**. O jeito mais fácil e grátis é o GitHub Pages:

1. No GitHub: **Settings → Pages → Branch** e escolha a branch, pasta `/ (root)`.
2. Abra `https://<seu-usuario>.github.io/Maiconteudo/motoboy/` no Chrome do celular.
3. Menu ⋮ → **Adicionar à tela inicial**. Pronto, vira um ícone de app.

Para testar no computador: `cd motoboy && python3 -m http.server 8000` e abra `http://localhost:8000`.

## ⚠️ Limitação importante (GPS com tela apagada)

Como é um app web, o Android/iPhone **pausa o GPS quando a tela apaga ou o app vai para segundo plano**. Por isso o app mantém a tela ligada durante o turno (dá pra desligar isso em Ajustes). Se o GPS for pausado, quando voltar o app soma a distância em linha reta até o novo ponto (fica um pouco abaixo do real).

Para contar km com a tela apagada é preciso transformar em **app nativo** (próximo passo sugerido abaixo).

## 🚀 Próximos passos sugeridos

1. **App Android nativo** (Capacitor ou React Native) → GPS em segundo plano com notificação fixa "turno ligado", igual aos apps de entrega.
2. **Modo nuvem** (Firebase/Supabase) → login e dados sincronizados entre celulares, não perde nada se trocar de aparelho.
3. **Mapa do trajeto** do dia (os pontos já estão sendo salvos).
4. Relatórios por semana/mês e por plataforma (qual paga melhor por hora).
5. Editar lançamentos, custos fixos da moto (óleo, pneu, parcela) rateados por km.
