import { Body, Controller, Get, Post } from '@nestjs/common';
import { RackScenarioDto } from './dto/rack-scenario.dto';
import { TelemetrySimulatorService } from './telemetry-simulator.service';

@Controller('simulation')
export class SimulationController {
  constructor(private readonly simulator: TelemetrySimulatorService) {}

  @Get('status')
  status() {
    return this.simulator.status();
  }

  @Post('start')
  start() {
    return this.simulator.start();
  }

  @Post('stop')
  stop() {
    return this.simulator.stop();
  }

  @Post('reset')
  reset() {
    return this.simulator.reset();
  }

  @Post('scenarios/overheat-rack')
  overheatRack(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('overheat-rack', dto.rackId);
  }

  @Post('scenarios/cooling-failure')
  coolingFailure() {
    return this.simulator.activateScenario('cooling-failure');
  }

  @Post('scenarios/power-drop')
  powerDrop() {
    return this.simulator.activateScenario('power-drop');
  }

  @Post('scenarios/high-humidity')
  highHumidity() {
    return this.simulator.activateScenario('high-humidity');
  }

  @Post('scenarios/sensor-offline')
  sensorOffline(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('sensor-offline', dto.rackId);
  }

  @Post('scenarios/ups-failover')
  upsFailover(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('ups-failover', dto.rackId);
  }
}
