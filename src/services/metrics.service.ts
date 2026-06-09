export class MetricsService {
  private metrics = {
    messagesProcessed: 0,
    duplicateMessages: 0,
    ordersCreated: 0,
    cartAbandoned: 0,
  };

  public increment(metric: keyof typeof this.metrics): void {
    this.metrics[metric]++;
  }

  public getMetrics() {
    return { ...this.metrics };
  }
}

// Singleton instance
export const metricsService = new MetricsService();
