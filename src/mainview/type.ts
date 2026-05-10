import { RPCSchema } from "electrobun";

export interface MyWebviewRPCType  {
  // functions that execute in the main process
  bun: RPCSchema<{
    requests: {
      closeScreenshotWindow: {
        params:void;
        response: void;
      };
    };
    messages: {
      
    };
  }>;
  // functions that execute in the browser context
  webview: RPCSchema<{
    requests: {
      receiveScreenshotPath: {
        params: {
          path: string;
        };
        response: void;
      };
      
      closeScreenshotWindow: {
        params:void;
        response: void;
      };
    
    };
   
  }>;
};