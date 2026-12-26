# Hibiscus Payment-Server aus dem offiziellen Quellcode (github.com/willuhn, GPL).
# Die Versionen sind bewusst festgelegt, damit jeder Bau dasselbe ergibt.
FROM eclipse-temurin:17-jdk-jammy AS bau
RUN apt-get update && apt-get install -y --no-install-recommends ant git && rm -rf /var/lib/apt/lists/*
WORKDIR /bau
COPY holen.sh bauen.sh /bau/
RUN bash holen.sh && bash bauen.sh

FROM eclipse-temurin:17-jre-jammy
RUN useradd --uid 1500 --create-home --home-dir /home/hibiscus hibiscus \
 && mkdir /daten && chown hibiscus:hibiscus /daten && chmod 700 /daten
COPY --from=bau /bau/fertig /opt/hibiscus
COPY start.sh /start.sh
USER hibiscus
WORKDIR /opt/hibiscus
EXPOSE 8080
ENTRYPOINT ["bash", "/start.sh"]
