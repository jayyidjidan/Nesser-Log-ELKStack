# Nesser Hotel Booking — Centralized Logging with ELK Stack

Centralized application logging for the **Nesser Hotel Booking** application using Elastic Agent, Logstash, Elasticsearch, and Kibana.

> **Application repository:** [Nesser-Hotel-Booking](https://github.com/jayyidjidan/Nesser-Hotel-Booking)  
> The link above is the root project repository. This repository contains the ELK Stack configuration and logging documentation.

## Overview

This project collects structured application logs from the Nesser Hotel Booking application running on a local Windows machine, forwards them to Logstash on an Ubuntu 24.04 Azure VM, stores the processed events in Elasticsearch, and explores them in Kibana.

The Elastic Agent runs in standalone mode on Windows. It is healthy and reads the application's `nesser.log` file through a `filestream` input. Logstash receives the events through its Beats input on TCP port `5044`, filters the Nesser log file, parses its JSON payload, normalizes important fields, and writes events to the `nesser-logs` index.

## Architecture

```text
┌─────────────────────────────────────────────────────────────┐
│ Local Windows Machine                                       │
│                                                             │
│ Nesser Hotel Booking (React + Express + TypeScript)          │
│          │                                                  │
│          ▼                                                  │
│ logs/nesser.log (structured JSON application logs)          │
│          │                                                  │
│          ▼                                                  │
│ Elastic Agent 9.5.7 (standalone, filestream)                  │
└──────────┬──────────────────────────────────────────────────┘
           │ Beats protocol / TCP 5044
           ▼
┌─────────────────────────────────────────────────────────────┐
│ Azure VM: vm-elk-lab (Ubuntu 24.04)                          │
│                                                             │
│ Logstash                                                     │
│  - Beats input                                               │
│  - Nesser log file filter                                    │
│  - Remove NUL characters                                     │
│  - Parse JSON                                                │
│  - Parse event timestamp                                     │
│  - Normalize fields for search                               │
│          │                                                  │
│          ▼                                                  │
│ Elasticsearch                                                │
│  - HTTPS endpoint                                            │
│  - Index: nesser-logs                                         │
│          │                                                  │
│          ▼                                                  │
│ Kibana                                                       │
│  - Discover                                                  │
│  - Dashboards                                                │
└─────────────────────────────────────────────────────────────┘
```

## Components

| Component | Location | Responsibility |
|---|---|---|
| Nesser Hotel Booking | Local Windows machine | Generates application and HTTP request logs. |
| Elastic Agent 9.5.7 | Local Windows machine | Reads `nesser.log` and forwards events to Logstash. |
| Logstash | Azure Ubuntu VM | Receives, filters, parses, and transforms log events. |
| Elasticsearch | Azure Ubuntu VM | Stores processed events in `nesser-logs`. |
| Kibana | Azure Ubuntu VM | Searches and visualizes the indexed events. |

### Observed environment

| Item | Observed value |
|---|---|
| Azure VM hostname | `vm-elk-lab` |
| Operating system | Ubuntu 24.04 |
| Elasticsearch / Logstash / Kibana | 9.5.7 |
| Elastic Agent | 9.5.7 |
| Logstash Beats input | TCP `5044` |
| Elasticsearch output index | `nesser-logs` |
| Agent mode | Standalone (not enrolled into Fleet) |
| Agent health | Healthy / Running |

The Agent status showed `Fleet: STOPPED — Not enrolled into Fleet` and `elastic-agent: HEALTHY — Running`. This is expected for the standalone configuration used by this project.

## Repository Structure

```text
.
├── README.md
├── .gitignore
├── application/
│   ├── logger.ts
│   └── http-logging-middleware.ts
├── elastic-agent/
│   └── elastic-agent.yml
├── elasticsearch/
│   ├── elasticsearch.yml
│   └── heap.options
├── logstash/
│   ├── logstash.yml
│   ├── pipelines.yml
│   ├── nesser-to-elasticsearch.conf
│   └── jvm.options
└── kibana/
    ├── kibana.yml
    └── node.options
```

Only project-relevant configuration examples are included. Vendor reference files, unused sample pipelines, backups, runtime logs, generated data, keystores, private keys, and certificates are intentionally excluded.

## Application-to-ELK Configuration

The application source of truth remains in the [Nesser-Hotel-Booking repository](https://github.com/jayyidjidan/Nesser-Hotel-Booking). The `application/` directory in this repository contains the relevant logging integration files copied as reference for this ELK project:

- `application/logger.ts` — structured application logger. It creates the `logs/` directory, writes one JSON object per line to `logs/nesser.log`, and also prints events to the console.
- `application/http-logging-middleware.ts` — HTTP request instrumentation extracted from the application's `server.ts`. It generates a request ID, returns it in the `X-Request-ID` response header, records request duration, and emits structured events when a request finishes or is aborted.

In the actual application repository, `server.ts` imports the logger from `src/server/utils/logger.ts`. The logger is the part that writes the file; Elastic Agent does not receive data directly from the Express process. Instead, the Agent monitors that file and ships new log events to Logstash.

### Application logging configuration

The logger uses these values:

| Setting | Value | Purpose |
|---|---|---|
| Service name | `nesser-hotel-booking` | Identifies the application in each log event. |
| Log directory | `logs` under the application working directory | Stores application log files. |
| Log filename | `nesser.log` | File monitored by Elastic Agent. |
| Encoding | UTF-8 | Writes log lines as UTF-8 without BOM. |
| Format | JSON Lines | One structured JSON event per line. |
| Levels | `INFO`, `WARN`, `ERROR`, `DEBUG` | Categorizes event severity. |

Each event includes a timestamp, level, service name, message, and optional metadata. The HTTP middleware adds fields such as `module`, `event`, `request_id`, `http_method`, `http_path`, `http_status_code`, and `response_time_ms`.

The monitored file path on the Windows machine is configured in `elastic-agent/elastic-agent.yml`. Keep that path aligned with the application's actual `logs/nesser.log` location.

Examples of event names observed in the application logging design include:

- `HTTP_REQUEST_COMPLETED`
- `HTTP_REQUEST_ABORTED`
- `USER_LOGIN_SUCCESS`
- `USER_LOGIN_FAILED`

Application log file monitored by Elastic Agent:

```text
C:\Users\<WINDOWS_USER>\Nesser-Hotel-Booking\logs\nesser.log
```

The path shown in the repository configuration is a portable placeholder. Update it to match the Windows account and application directory on the machine where the Agent is installed.

## Configuration Reference

### 1. Elastic Agent

File: `elastic-agent/elastic-agent.yml`

The inspected Windows Agent configuration uses a `filestream` input and a Logstash output.

| Property | Purpose | Project value |
|---|---|---|
| `outputs.default.type` | Output type | `logstash` |
| `outputs.default.hosts` | Logstash destination | `<LOGSTASH_HOST>:5044` |
| `inputs[].id` | Input identifier | `nesser-auth-logs` |
| `inputs[].type` | File input type | `filestream` |
| `data_stream.namespace` | Data stream namespace | `lab` |
| `streams[].id` | Stream identifier | `nesser-auth-filestream` |
| `data_stream.dataset` | Dataset name | `nesser.auth` |
| `data_stream.type` | Data stream type | `logs` |
| `paths` | File to monitor | Nesser `nesser.log` |

The configuration is standalone; it does not require Fleet enrollment. The actual inspected Agent configuration was verified against the effective output of `elastic-agent.exe inspect`.

### 2. Elasticsearch

File: `elasticsearch/elasticsearch.yml`

| Property | Purpose | Observed value |
|---|---|---|
| `cluster.initial_master_nodes` | Initial cluster manager discovery configuration for first cluster bootstrap | `vm-elk-lab` |
| `http.host` | HTTP interface bind address | `0.0.0.0` |
| `xpack.security.enabled` | Enables Elasticsearch security | `true` |
| `xpack.security.enrollment.enabled` | Enables enrollment workflow | `true` |
| `xpack.security.http.ssl.enabled` | Enables TLS for the HTTP interface | `true` |
| `xpack.security.http.ssl.keystore.path` | HTTP TLS keystore location | `certs/http.p12` |
| `xpack.security.transport.ssl.enabled` | Enables TLS for transport communication | `true` |
| `xpack.security.transport.ssl.verification_mode` | Transport certificate verification mode | `certificate` |
| `xpack.security.transport.ssl.keystore.path` | Transport keystore location | `certs/transport.p12` |
| `xpack.security.transport.ssl.truststore.path` | Transport truststore location | `certs/transport.p12` |

The repository does not contain the actual keystore, truststore, certificates, or credentials. The paths refer to files provisioned separately on the VM.

File: `elasticsearch/heap.options`

The inspected JVM heap configuration showed a fixed initial and maximum heap of `2g`:

```text
-Xms2g
-Xmx2g
```

This is a memory sizing setting; adjust it according to the VM's available memory and the resource needs of the complete ELK stack.

### 3. Logstash

File: `logstash/pipelines.yml`

```yaml
- pipeline.id: main
  path.config: "/etc/logstash/conf.d/*.conf"
```

The `main` pipeline loads active `.conf` files from `/etc/logstash/conf.d/`. Backup files and files ending in `.disabled` are not loaded by this wildcard.

File: `logstash/logstash.yml`

| Property | Purpose | Observed value |
|---|---|---|
| `path.data` | Logstash persistent data directory | `/var/lib/logstash` |
| `path.logs` | Logstash application log directory | `/var/log/logstash` |

File: `logstash/nesser-to-elasticsearch.conf`

**Input**

The Beats input listens on TCP port `5044` and identifies the input as `nesser_elastic_agent`. It receives events forwarded by Elastic Agent.

**Filter**

1. The conditional only processes events whose `[log][file][path]` ends in `nesser.log` (case-insensitive).
2. The Ruby filter removes NUL (`\\u0000`) characters from the message before JSON parsing.
3. The JSON filter parses `message` into the `nesser` object. A parsing failure receives the `_nesser_json_parse_failure` tag.
4. When JSON parsing succeeds, the date filter reads `[nesser][timestamp]` in ISO 8601 format and writes it to `@timestamp`.
5. The mutate filter maps application fields into searchable fields: `log.level`, `event.action`, `event.module`, `user.id`, `http.request.method`, `http.response.status_code`, and `url.path`.
6. When the application module exists, the pipeline sets `event.dataset` and `data_stream.dataset` to `nesser.<module>`.
7. The pipeline labels events with `labels.environment=lab`.
8. Events that do not match the Nesser log file condition are dropped.

**Output**

| Property | Purpose | Value |
|---|---|---|
| `hosts` | Elasticsearch endpoint | `https://localhost:9200` |
| `user` | Elasticsearch account | `elastic` |
| `password` | Password variable reference | `${es_password}` |
| `ssl_enabled` | Enable TLS | `true` |
| `ssl_certificate_authorities` | CA certificate used for verification | `/etc/logstash/certs/http_ca.crt` |
| `index` | Destination index | `nesser-logs` |

The Elasticsearch password is read from the Logstash environment variable `es_password`; do not replace it with a literal password in this repository.

File: `logstash/jvm.options`

The inspected Logstash JVM heap was configured with:

```text
-Xms1g
-Xmx1g
```

Additional active JVM options retained in the repository are `-Djava.awt.headless=true`, `-Dfile.encoding=UTF-8`, `-XX:+HeapDumpOnOutOfMemoryError`, and `-Djava.security.egd=file:/dev/urandom`.

### 4. Kibana
<img width="1920" height="869" alt="image" src="https://github.com/user-attachments/assets/f2f7c461-2c6f-44da-8417-a01553777655" />

File: `kibana/kibana.yml`

| Property | Purpose |
|---|---|
| `logging.appenders.file.type` | Writes Kibana logs to a file appender. |
| `logging.appenders.file.fileName` | Log file path: `/var/log/kibana/kibana.log`. |
| `logging.appenders.file.layout.type` | Uses JSON log layout. |
| `logging.root.appenders` | Enables default and file appenders. |
| `pid.file` | Kibana PID path: `/run/kibana/kibana.pid`. |
| `elasticsearch.hosts` | Elasticsearch HTTPS endpoint. |
| `elasticsearch.serviceAccountToken` | Service account authentication token, supplied through an environment placeholder. |
| `elasticsearch.ssl.certificateAuthorities` | CA certificate path used by Kibana. |
| `xpack.fleet.outputs` | Default Fleet output configuration and trusted CA fingerprint. |

Replace `<ELASTICSEARCH_HOST>`, `<ELASTICSEARCH_CA_CERTIFICATE>`, and `<CA_TRUSTED_FINGERPRINT>` with the matching values on the target VM. Supply the service account token securely through `KIBANA_SERVICE_ACCOUNT_TOKEN`; never commit a real token.

File: `kibana/node.options`

| Option | Purpose |
|---|---|
| `--max-old-space-size=1024` | Sets Node.js old-space memory limit to 1024 MB. |
| `--unhandled-rejections=warn` | Configures handling of unhandled promise rejections. |
| `--dns-result-order=ipv4first` | Prefers IPv4 DNS results. |

## Data Flow

1. The Nesser application writes structured JSON events to `nesser.log`.
2. Elastic Agent's `filestream` input monitors that file on Windows.
3. Agent forwards events to the Logstash host on TCP port `5044`.
4. Logstash accepts the Beats events and checks the originating log path.
5. Logstash removes NUL characters, parses the JSON payload, and converts the event timestamp to `@timestamp`.
6. Logstash maps application properties into fields that are easier to filter and aggregate.
7. Logstash sends processed events over HTTPS to Elasticsearch.
8. Elasticsearch stores the events in the `nesser-logs` index.
9. Kibana Discover and dashboards provide search and visualization for the indexed log events.

## Validation and Operations

### Windows — Elastic Agent

Run PowerShell as Administrator:

```powershell
Get-Service "Elastic Agent"

& "C:\Program Files\Elastic\Agent\data\elastic-agent-9.5.7-601617\elastic-agent.exe" status

& "C:\Program Files\Elastic\Agent\data\elastic-agent-9.5.7-601617\elastic-agent.exe" inspect
```

Expected status for this standalone setup:

- Elastic Agent: `HEALTHY` / `Running`
- Fleet: `STOPPED` / `Not enrolled into Fleet`

### Ubuntu — Logstash

Check the service:

```bash
sudo systemctl status logstash
```

Check that Logstash listens on TCP port 5044:

```bash
sudo ss -lntp | grep 5044
```

Validate the pipeline before restarting the service:

```bash
sudo /usr/share/logstash/bin/logstash --path.settings /etc/logstash -t
```

### Elasticsearch

Check cluster health and the target index from an authorized host:

```bash
curl --cacert /path/to/http_ca.crt -u elastic https://localhost:9200/_cluster/health
curl --cacert /path/to/http_ca.crt -u elastic https://localhost:9200/_cat/indices/nesser-logs?v
```

The commands prompt for credentials when needed. Do not place passwords directly in shell history.

## Security Notes

- Do not commit `.env`, Logstash keystores, Kibana keystores, Fleet enrollment artifacts, passwords, API keys, service account tokens, private keys, certificates, or runtime log files.
- Use environment variables or the supported keystore mechanism for secrets.
- Replace the example Logstash host and Windows user path before deploying the configuration.
- Restrict TCP port `5044` at the VM firewall/network layer to trusted Agent sources.
- Elasticsearch and Kibana should use TLS with the correct CA certificates.
- The configuration files in this repository are sanitized examples of the inspected setup. Validate paths, credentials, certificate files, and service settings in the target environment before applying them.

## Scope

This repository documents the centralized logging pipeline for Nesser Hotel Booking. It focuses on application log collection, parsing, indexing, search, and dashboards. Alerting is not included in this project scope.
