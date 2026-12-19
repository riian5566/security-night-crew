# 6-Hour Unattended Run Runbook

This document outlines the procedure for running the unattended 6-hour process.

## Process Overview
The run executes in 6-hour cycles, ensuring continuous operations through automated management.

## Key Components

### Proxies
Network traffic is routed through the configured environment proxies to ensure connectivity with internal services while maintaining security isolation.

### Pacing
The system maintains a steady-state request rate, dynamically adjusted based on latency metrics from the backend.

### Checkpoint Resume
The system periodically saves its internal state to the `runs/` directory. If the process is interrupted, it will automatically resume from the last successful checkpoint upon restart.

### Watchdog
A background monitor periodically checks the health of the process. If the process becomes unresponsive or exceeds resource limits, the watchdog performs a controlled restart.

### Morning Report
Upon completion of a cycle or at the start of each day, a summary report is generated. This report includes:
- Total operations performed
- Error rates and failure analysis
- Resource utilization metrics
- Pending tasks for the next cycle
