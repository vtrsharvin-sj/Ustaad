// Keeps the circuit framed in the lesson workspace (task 9.16): frames at topic and step start, and when the
// circuit or the canvas changes size, until the learner zooms or pans themselves in this topic.
import { useEffect } from 'react';
import { framingController } from '../services/circuitFramingAdapter';

export function useCircuitFraming(topicKey: string, step: number, ready: boolean): void {
  useEffect(() => {
    framingController.start();
    return () => framingController.stop();
  }, []);
  useEffect(() => {
    framingController.topicStart();
  }, [topicKey]);
  useEffect(() => {
    if (ready) framingController.stepStart();
  }, [topicKey, step, ready]);
}
