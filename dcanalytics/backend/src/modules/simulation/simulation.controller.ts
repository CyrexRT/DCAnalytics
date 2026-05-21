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

  @Post('scenarios/normal-operation')
  normalOperation() {
    return this.simulator.activateScenario('normal-operation');
  }

  @Post('scenarios/overheat-rack')
  overheatRack(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('overheat-rack', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  @Post('scenarios/cooling-failure')
  coolingFailure(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('cooling-failure', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  @Post('scenarios/power-drop')
  powerDrop() {
    return this.simulator.activateScenario('power-drop');
  }

  @Post('scenarios/power-overload')
  powerOverload(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('power-overload', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  @Post('scenarios/high-humidity')
  highHumidity(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('high-humidity', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  @Post('scenarios/sensor-offline')
  sensorOffline(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('sensor-offline', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  @Post('scenarios/ups-failover')
  upsFailover(@Body() dto: RackScenarioDto) {
    return this.simulator.activateScenario('ups-failover', this.rackTargets(dto), dto.demoRackIds ?? []);
  }

  private rackTargets(dto: RackScenarioDto) {
    return dto.rackIds?.length ? dto.rackIds : dto.rackId ? [dto.rackId] : [];
  }
}
