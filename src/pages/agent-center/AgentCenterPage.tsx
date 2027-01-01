import React from 'react';
import { useAgentWorkbench } from './hooks/useAgentWorkbench';
import { GatewayProfileManager } from './components/GatewayProfileManager';
import { FinancialTaskWorkbench } from './components/FinancialTaskWorkbench';

export type { SavedGatewayProfile } from '../../hooks/useGatewayProfiles';

export const AgentCenterPage: React.FC = () => {
  const wb = useAgentWorkbench();

  return (
    <div className="space-y-4 max-w-5xl mx-auto p-2 text-xs text-slate-800 dark:text-slate-200">
      <GatewayProfileManager
        profiles={wb.profiles}
        name={wb.name}
        setName={wb.setName}
        baseUrl={wb.baseUrl}
        setBaseUrl={wb.setBaseUrl}
        modelId={wb.modelId}
        setModelId={wb.setModelId}
        apiKey={wb.apiKey}
        setApiKey={wb.setApiKey}
        models={wb.models}
        msg={wb.msg}
        harnessModels={wb.harnessModels}
        onRefreshHealth={wb.refreshHarnessHealth}
        onActivateProfile={wb.onActivateProfile}
        onEditProfile={wb.onEditProfile}
        onDeleteProfile={wb.onDeleteProfile}
        onGatewayAction={wb.onGatewayAction}
        onSave={wb.onSave}
      />

      <FinancialTaskWorkbench
        activeMode={wb.activeMode}
        prompt={wb.prompt}
        setPrompt={wb.setPrompt}
        toolSteps={wb.toolSteps}
        approvalRequired={wb.approvalRequired}
        out={wb.out}
        busy={wb.busy}
        onSelectMode={wb.onSelectMode}
        onRunTask={wb.onRunTask}
      />
    </div>
  );
};

export default AgentCenterPage;
